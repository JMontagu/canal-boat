import * as THREE from 'three';
import { bankTop } from '../core/bankTop';
import type { Config } from '../core/config';
import type { Heightmap, Pt } from '../core/heightmap';
import { brassRingTexture, compassRingTexture, softSpotTexture } from './inkTextures';
import { INK } from './surveyGuide';
import type { Frame, View } from './view';

/** What the canal end's ring is doing. */
export interface CanalEndLook {
  at: Pt;
  /** The way the canal runs as it ends. */
  heading: Pt;
  /** It can be used: a survey can start, or one is in progress. */
  shown: boolean;
  /** Seconds to fade in or out over, in place of `survey.ringTurn`. */
  fadeIn?: number;
  /** A press on it is held. */
  held: boolean;
  surveying: boolean;
  /** The cursor is over it. */
  hot: boolean;
  /** Its line has just been approved: how much of it still shows, fading with the seal. */
  fading?: number;
  /** Counts the changes to the ground (`Site.revision`). */
  revision: number;
}

/** Grid cells across the sheet the ring is laid on, so that it can lie over the ground. */
const CELLS = 24;
/** How far it lies above the ground once down. */
const LIE = 0.16;
/** Sizes of the glow and the parchment wash, in ring widths. */
const GLOW = 1.3;
const WASH = 1.05;
const WASH_OPACITY = 0.85;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** The brass, with a bright glint sweeping across it. */
const GLINT = `
uniform sampler2D uMap;
uniform float uTime;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float sweep = fract((vUv.x + vUv.y) * 0.5 - uTime * 0.22);
  float glint = pow(max(0.0, 1.0 - abs(sweep - 0.5) * 7.0), 2.0);
  gl_FragColor = vec4(t.rgb + vec3(1.0, 0.92, 0.65) * glint * 0.7, t.a * uAlpha);
  #include <colorspace_fragment>
}`;

/**
 * The height of the ring at rest: floating level with the banks, or down on the ground for a
 * survey. Pointers are matched against it there, not where it is while turning.
 */
export function ringRest(
  hm: Heightmap,
  level: number,
  at: Pt,
  heading: Pt,
  cfg: Config,
  surveying: boolean,
): number {
  if (surveying) return hm.surfaceAt(at.x, at.z) + LIE;
  const shape = { level, canal: cfg.canal, towpath: cfg.towpath };
  return bankTop(hm, at, heading, shape) + cfg.survey.ringFloat;
}

/** A flat sheet `size` across, to be laid at whatever height each point wants. */
const sheet = (): THREE.BufferGeometry =>
  new THREE.PlaneGeometry(1, 1, CELLS, CELLS).rotateX(-Math.PI / 2);

/**
 * The ring at the canal end, which is pressed to start a survey and to cancel it. Waiting, it is
 * brass, floating level with the banks in a golden glow; pressed, it sinks and turns to ink, and
 * for the survey it lies on the canal bed on a patch of the survey's parchment.
 */
export class CanalEndRing implements View {
  readonly label = 'canal end';
  readonly group = new THREE.Group();
  /** How far it has gone from floating brass (0) to ink on the bed (1). */
  down = 0;
  /** How far faded in, from 0 to 1. */
  amount = 0;
  private readonly brass: THREE.Mesh;
  private readonly glint: THREE.ShaderMaterial;
  private readonly glow: THREE.Mesh;
  private readonly wash: THREE.Mesh;
  private readonly ink: THREE.Mesh;
  private placed: CanalEndLook | null = null;
  private laid = '';

  constructor(
    private readonly hm: Heightmap,
    /** The water level of the pound the canal end is in. */
    private readonly level: number,
    private readonly look: () => CanalEndLook | null,
  ) {
    this.glint = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uMap: { value: brassRingTexture() }, uTime: { value: 0 }, uAlpha: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: GLINT,
    });
    const flat = (params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...params });
    const spot = softSpotTexture();
    const mesh = (material: THREE.Material, order: number): THREE.Mesh => {
      const m = new THREE.Mesh(sheet(), material);
      m.renderOrder = order;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    // The wash lies under the survey's ink (order 6), the rings over it.
    this.wash = mesh(flat({ map: spot, color: INK.washValid }), 5);
    this.glow = mesh(
      flat({ map: spot, color: '#ffd27a', blending: THREE.AdditiveBlending, toneMapped: false }),
      7,
    );
    this.ink = mesh(flat({ map: compassRingTexture(), color: INK.valid }), 8);
    this.brass = mesh(this.glint, 9);
    this.group.visible = false;
  }

  /** How much of it shows, from 0 to 1. */
  get lit(): number {
    return this.amount;
  }

  update({ dt, time, cfg }: Frame): void {
    const look = this.look();
    const shown = look?.shown ?? false;
    const turn = cfg.survey.ringTurn;
    const toward = (v: number, to: number, over = turn): number => {
      if (over <= 0) return to;
      const step = dt / over;
      return Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step;
    };
    if (look?.fading) this.amount = look.fading;
    else if (dt > 0) {
      this.amount = toward(this.amount, Number(shown), look?.fadeIn);
      // A ring fading out stays as it was; one that shows goes toward what is being done.
      if (look && shown) this.down = toward(this.down, look.held ? 0.5 : Number(look.surveying));
    }
    // It fades out where it is: only one that shows moves to its place.
    if (look && (shown || !this.placed)) this.placed = look;
    const at = this.placed;
    this.group.visible = this.amount > 0 && at !== null;
    if (!this.group.visible || !at) return;
    this.lay(at, cfg);
    this.paint(at, time, cfg);
  }

  /** Lay the sheets between floating level with the banks and lying on the ground. */
  private lay(look: CanalEndLook, cfg: Config): void {
    const size = (cfg.canal.width / 2 + 0.9) * 2 * cfg.survey.markerSize;
    const key = [look.at.x, look.at.z, size, this.down, look.revision, cfg.survey.ringFloat].join();
    if (key === this.laid) return;
    this.laid = key;
    const float = ringRest(this.hm, this.level, look.at, look.heading, cfg, false);
    const eased = this.down * this.down * (3 - 2 * this.down);
    for (const [mesh, scale, lift] of [
      [this.wash, WASH, -0.03],
      [this.glow, GLOW, -0.02],
      [this.ink, 1, 0],
      [this.brass, 1, 0.01],
    ] as const) {
      const flat = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const uv = mesh.geometry.getAttribute('uv');
      for (let i = 0; i < flat.count; i++) {
        const x = look.at.x + (uv.getX(i) - 0.5) * size * scale;
        const z = look.at.z - (uv.getY(i) - 0.5) * size * scale;
        const ground = this.hm.surfaceAt(x, z) + LIE;
        flat.setXYZ(i, x, float + (ground - float) * eased + lift, z);
      }
      flat.needsUpdate = true;
    }
  }

  private paint(look: CanalEndLook, time: number, cfg: Config): void {
    const { amount, down } = this;
    this.glint.uniforms.uTime!.value = time;
    this.glint.uniforms.uAlpha!.value = amount * (1 - down);
    const basic = (m: THREE.Mesh): THREE.MeshBasicMaterial => m.material as THREE.MeshBasicMaterial;
    const lit = cfg.survey.ringGlow * (look.hot ? 1.5 : 1);
    basic(this.glow).opacity = Math.min(1, lit) * amount * (1 - down);
    basic(this.wash).opacity = WASH_OPACITY * amount * down;
    basic(this.ink).opacity = amount * down;
    basic(this.ink).color.copy(look.surveying ? INK.validHot : INK.valid);
    this.brass.visible = down < 1;
    this.glow.visible = down < 1;
    this.wash.visible = down > 0;
    this.ink.visible = down > 0;
  }

  dispose(): void {
    for (const m of [this.brass, this.glow, this.wash, this.ink]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
