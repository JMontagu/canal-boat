import * as THREE from 'three';
import type { Config } from '../core/config';
import type { MapData } from '../core/mapgen';
import { ease } from '../core/opening';
import type { Frame, View } from './view';

/** How high up the dock's light it leaves, and how high over the canal's end it lands. */
const LEAVES_AT = 8;
const LANDS_AT = 0.6;
/** How sharply its arc is bent over: it tops out about 16 up, over the hill and its trees. */
const BEND = 0.0047;
/**
 * How far beyond the ink it is led by the canal's own line: what swings it out to the side. Much
 * more than this, and it leaves an upright phone's picture on some maps.
 */
const LED = 16;
/** It comes down the last of its way at least this far along the canal's line. */
const STRAIGHT = 4;
const SAMPLES = 160;

/**
 * The glint's way through the air: from the dock's light, out to one side and over the hill, and
 * down along the canal's own line to its end (opening AC-8, AC-17).
 */
export class GlintPath {
  /** Points on the ground plan, and how far each is from the canal's end along the way. */
  private readonly plan: Array<{ x: number; z: number; left: number }> = [];
  private readonly ink: number;

  constructor(
    private readonly map: Pick<MapData, 'lock' | 'dock' | 'stub' | 'H'>,
    cfg: Config,
  ) {
    const { dir } = map.lock;
    const end = map.stub[map.stub.length - 1]!;
    this.ink = cfg.opening.inkLength;
    const straight = Math.max(this.ink, STRAIGHT);
    const ahead = (by: number) => ({ x: end.x + dir.x * by, z: end.z + dir.z * by });
    const from = map.dock.pos;
    const [lead, join] = [ahead(straight + LED), ahead(straight)];
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES;
      const [a, b, c] = [(1 - u) ** 2, 2 * u * (1 - u), u ** 2];
      this.plan.push({
        x: a * from.x + b * lead.x + c * join.x,
        z: a * from.z + b * lead.z + c * join.z,
        left: 0,
      });
    }
    this.plan.push({ ...end, left: 0 });
    for (let i = this.plan.length - 2; i >= 0; i--) {
      const [p, q] = [this.plan[i]!, this.plan[i + 1]!];
      p.left = q.left + Math.hypot(q.x - p.x, q.z - p.z);
    }
  }

  /** How far along the ground it has still to go, `u` of the way through its flight. */
  private left(u: number): number {
    return this.plan[0]!.left * (1 - ease(u));
  }

  /** Where it is, `u` of the way through its flight, from 0 to 1. */
  at(u: number, into = new THREE.Vector3()): THREE.Vector3 {
    const { plan } = this;
    const left = this.left(u);
    const whole = plan[0]!.left;
    let i = plan.length - 2;
    while (i > 0 && plan[i]!.left < left) i--;
    const [p, q] = [plan[i]!, plan[i + 1]!];
    const t = p.left === q.left ? 1 : (p.left - left) / (p.left - q.left);
    const climb = (LEAVES_AT - LANDS_AT) / whole + BEND * whole;
    const h = LANDS_AT + climb * left - BEND * left * left;
    return into.set(p.x + (q.x - p.x) * t, this.map.H + h, p.z + (q.z - p.z) * t);
  }

  /** How much of the ink trail it has drawn beneath it by then, from 0 to 1. */
  inked(u: number): number {
    return this.ink > 0 ? Math.max(0, 1 - this.left(u) / this.ink) : 0;
  }
}

/** What the glint is doing: how far through its flight, and how far gone into the ring. */
export interface GlintLook {
  path: GlintPath;
  flown: number;
  /** From 0, as it lands, to 1, when the ring has taken its place. */
  gone: number;
}

/** The spark itself and the few embers that hang in the air behind it. */
const EMBERS = 16;
/** How far back along its flight the last ember is, as a share of it. */
const BEHIND = 0.075;

const VERT = /* glsl */ `
attribute vec3 aAt;
attribute float aSize;
attribute float aAlpha;
varying vec2 vP;
varying float vA;
void main() {
  vP = position.xy;
  vA = aAlpha;
  vec4 mv = modelViewMatrix * vec4(aAt, 1.0);
  mv.xy += position.xy * aSize;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
varying vec2 vP;
varying float vA;
void main() {
  float d = length(vP);
  if (d > 1.0) discard;
  float halo = pow(1.0 - d, 2.6);
  float core = smoothstep(0.26, 0.08, d);
  float rays = smoothstep(0.05, 0.0, min(abs(vP.x), abs(vP.y))) * smoothstep(1.0, 0.1, d);
  vec3 c = mix(uColor, vec3(1.0, 0.96, 0.8), core);
  float a = vA * min(1.0, 0.85 * halo + core + 0.6 * rays);
  // Partly laid over what is behind it and partly added, so that it stays gold on pale land too.
  gl_FragColor = vec4(c * a, a * 0.6);
}`;

/** One small spark of the dock light's gold, on its way to light the ring at the canal's end. */
export class Glint implements View {
  readonly label = 'glint';
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly p = new THREE.Vector3();

  constructor(private readonly look: () => GlintLook | null) {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geo.setIndex(quad.getIndex());
    this.geo.setAttribute('position', quad.getAttribute('position'));
    for (const [name, n] of [
      ['aAt', 3],
      ['aSize', 1],
      ['aAlpha', 1],
    ] as const)
      this.geo.setAttribute(
        name,
        new THREE.InstancedBufferAttribute(new Float32Array(EMBERS * n), n),
      );
    this.geo.instanceCount = EMBERS;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#ffd06a') } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      fog: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
  }

  update({ time }: Frame): void {
    const look = this.look();
    this.mesh.visible = look !== null && look.gone < 1;
    if (!look || !this.mesh.visible) return;
    const at = this.geo.getAttribute('aAt');
    const size = this.geo.getAttribute('aSize');
    const alpha = this.geo.getAttribute('aAlpha');
    // It comes up out of the light, and opens out into the ring.
    const born = Math.min(1, look.flown / 0.06);
    const shown = 1 - ease(look.gone);
    for (let i = 0; i < EMBERS; i++) {
      const back = i / (EMBERS - 1);
      const u = look.flown + (look.gone > 0 ? look.gone * 0.1 : 0) - back * BEHIND;
      look.path.at(Math.min(1, Math.max(0, u)), this.p);
      // The embers sink a little as they cool.
      at.setXYZ(i, this.p.x, this.p.y - back * back * 0.5, this.p.z);
      const twinkle = 1 + 0.12 * Math.sin(time * 19) + 0.08 * Math.sin(time * 31 + 1);
      size.setX(i, i === 0 ? 1.7 * twinkle * (1 + look.gone) : 0.62 * (1 - back) + 0.1);
      alpha.setX(i, born * shown * (i === 0 ? 1 : 0.5 * (1 - back) ** 1.5));
    }
    for (const a of [at, size, alpha]) a.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.mesh.removeFromParent();
  }
}
