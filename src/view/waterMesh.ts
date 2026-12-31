import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { WaterProfile } from '../core/lockRun';
import { wallOffset } from '../core/retaining';
import { BRUSH_GLSL, BRUSH_UNIFORMS } from './brushwork';
import { CLOUD_GLSL, cloudShade } from './cloudShade';
import { rippleMap, SWELL_GLSL } from './ripples';
import { SKY_GLSL, SKY_UNIFORMS } from './sky';
import type { Frame, View } from './view';

const VERT = /* glsl */ `
attribute float aDepth;
// At a water's edge: how far out it moves (x, z) for each unit it rises, and 1. Elsewhere nothing.
attribute vec3 aSwell;
uniform float uTime;
${SWELL_GLSL}
varying vec2 vUv;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vDepth = aDepth;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  if (aSwell.z > 0.0) {
    float h = swellAt(wp.xz, uTime);
    wp.xyz += h * vec3(aSwell.x, 1.0, aSwell.y);
  }
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

/**
 * How the sky shows on the water. Its share is `least` looking straight down and grows by `low`
 * toward the horizon, slowly at first (`power`), so the usual camera sees the water's own colour.
 * `clear` is how much plain blue is mixed into the painted sky, `cool` dims it, and `deep` tints
 * it to the water's brown-green, less and less as the view gets lower.
 */
export const WATER_SKY = {
  least: 0.04,
  low: 0.9,
  power: 4,
  most: 0.72,
  clear: 0.15,
  cool: [0.74, 0.82, 0.84],
  deep: [0.7, 0.95, 0.6],
} as const;
const glsl = (v: number): string => v.toFixed(3);
const glsl3 = (v: readonly number[]): string => `vec3(${v.map(glsl).join(', ')})`;

/**
 * Still canal water: its own brown-green looking down into it, and a soft reflection of the
 * painted sky toward the far side, kept darker along both banks. It is all but motionless.
 */
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSky;
uniform float uTime;
varying vec2 vUv;
varying float vDepth;
varying vec3 vWorld;
${BRUSH_GLSL}
${CLOUD_GLSL}
${SKY_GLSL}
#include <fog_pars_fragment>
void main() {
  vec3 view = normalize(cameraPosition - vWorld);
  float broad = softNoise(vWorld.xz * 0.021) - 0.5;
  float slow = softNoise(vWorld.xz * 0.06 + 0.4 + uTime * 0.0015) - 0.5;
  vec3 n = normalize(vec3(slow * 0.05, 1.0, broad * 0.05));
  float facing = max(dot(n, view), 0.0);
  float bank = smoothstep(0.0, 0.30, vUv.x) * smoothstep(1.0, 0.70, vUv.x);
  float low = pow(1.0 - facing, ${glsl(WATER_SKY.power)});
  float shine = uSky * (${glsl(WATER_SKY.least)} + ${glsl(WATER_SKY.low)} * low)
    * mix(0.35, 1.0, bank) * (1.0 + 0.7 * slow);
  vec3 toSky = reflect(-view, n);
  float glint = smoothstep(0.70, 0.82, softNoise(vec2(vUv.x * 0.10 + 0.6, vUv.y * 0.012)))
    * pow(max(dot(toSky, uSunDir), 0.0), 3.0);
  toSky.y = max(toSky.y, 0.05);
  vec3 col = uColor * (1.0 + 0.35 * broad + 0.25 * slow);
  vec3 sky = mix(paintedSky(toSky, 0.35), uSkyBlue, ${glsl(WATER_SKY.clear)}) * ${glsl3(WATER_SKY.cool)};
  sky *= mix(${glsl3(WATER_SKY.deep)}, vec3(1.0), min(1.0, 2.0 * low));
  col = mix(col, sky, clamp(shine, 0.0, ${glsl(WATER_SKY.most)}));
  col += vec3(1.0, 0.95, 0.8) * glint * 0.10;
  col *= 1.0 - 0.5 * (1.0 - sunThrough(vWorld.xz));
  float edge = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
  float a = uOpacity * smoothstep(0.0, 0.2, vDepth) * mix(0.62, 1.0, edge);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // It shows one side at a time or adds up in any order, so it need not be drawn twice.
    forceSinglePass: true,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...BRUSH_UNIFORMS,
      ...cloudShade.uniforms,
      ...SKY_UNIFORMS,
      ...rippleMap.uniforms,
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 0.7 },
      uSky: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });
}

/** Colour the water as the look settings say, at this moment. */
export function applyWater(m: THREE.ShaderMaterial, look: Config['look'], time: number): void {
  const u = m.uniforms;
  (u.uColor?.value as THREE.Color).set(look.waterColor);
  (u.uOpacity as { value: number }).value = look.waterOpacity;
  (u.uSky as { value: number }).value = look.waterSky;
  (u.uTime as { value: number }).value = time;
}

const MAX_SAMPLES = 1000;
/** The water is drawn this far above its level, clear of ground at the same height. */
const WATER_LIFT = 0.02;
/** Where the ribbon's points lie across it, from one edge to the other. */
export const ACROSS = [0, 0.17, 0.5, 0.83, 1] as const;
/** The ribbon keeps its two edges first, a pair to a sample, and the points between them after. */
const INNER = MAX_SAMPLES * 2;
const vertexAt = (i: number, k: number): number =>
  k === 0 ? i * 2 : k === 4 ? i * 2 + 1 : INNER + i * 3 + k - 1;

/** Water this deep or deeper is drawn at full strength, as the shader has it. */
const FULL_SHEEN = 0.2;

/** How strongly the water at sample `i` is drawn: faint where shallow, and at the fill front. */
const sheen = (prof: WaterProfile, i: number): number =>
  Math.min(FULL_SHEEN, prof.depth[i] as number) * (prof.shown[i] as number);

/** How far from the lock's centre the chamber water reaches: the end of the lock walls. */
export const LOCK_WATER_END = 2.4;
/** The exit strip reaches this far, a little past where the dug canal starts. */
export const EXIT_WATER_END = 3.35;
const CAP_SEGMENTS = 12;

/** A ribbon of water that follows the canal, widening with depth, plus the water inside the lock. */
export class CanalWater implements View {
  readonly group = new THREE.Group();
  readonly material = createWaterMaterial();
  private readonly ribbon: THREE.Mesh;
  readonly lockQuad: THREE.Mesh;
  /** Water in the strip between the open gates and the first dug sample, which nothing else covers. */
  readonly exitQuad: THREE.Mesh;
  private readonly exitAttrs: { pos: THREE.BufferAttribute; depth: THREE.BufferAttribute };
  /** A round cap on the leading end of the water, so it fills the rounded end of the trench. */
  readonly cap: THREE.Mesh;
  private readonly capPos = new Float32Array((CAP_SEGMENTS + 2) * 3);
  private readonly capUv = new Float32Array((CAP_SEGMENTS + 2) * 2);
  private readonly capDepth = new Float32Array(CAP_SEGMENTS + 2);
  private readonly capGeo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array(MAX_SAMPLES * 5 * 3);
  private readonly uv = new Float32Array(MAX_SAMPLES * 5 * 2);
  private readonly depth = new Float32Array(MAX_SAMPLES * 5);
  private readonly swell = new Float32Array(MAX_SAMPLES * 5 * 3);
  private readonly geo = new THREE.BufferGeometry();
  private readonly lockAttrs: { pos: THREE.BufferAttribute; depth: THREE.BufferAttribute };
  /** Water surface height at each sample while water is present. */
  surfaceY: number[] = [];

  constructor(
    private readonly game: Game,
    cfg: Config,
  ) {
    const index = new Uint32Array((MAX_SAMPLES - 1) * 24);
    for (let i = 0; i < MAX_SAMPLES - 1; i++)
      for (let k = 0; k < 4; k++) {
        const [a, b] = [vertexAt(i, k), vertexAt(i, k + 1)];
        const [c, d] = [vertexAt(i + 1, k), vertexAt(i + 1, k + 1)];
        index.set([a, c, b, b, c, d], i * 24 + k * 6);
      }
    this.geo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      'uv',
      new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      'aDepth',
      new THREE.BufferAttribute(this.depth, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setAttribute(
      'aSwell',
      new THREE.BufferAttribute(this.swell, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.geo.setDrawRange(0, 0);
    this.ribbon = new THREE.Mesh(this.geo, this.material);
    this.ribbon.frustumCulled = false;
    this.ribbon.renderOrder = 2;
    this.group.add(this.ribbon);

    const capIndex: number[] = [];
    for (let k = 0; k < CAP_SEGMENTS; k++) capIndex.push(0, k + 1, k + 2);
    this.capGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.capPos, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.capGeo.setAttribute(
      'uv',
      new THREE.BufferAttribute(this.capUv, 2).setUsage(THREE.DynamicDrawUsage),
    );
    this.capGeo.setAttribute(
      'aDepth',
      new THREE.BufferAttribute(this.capDepth, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.capGeo.setIndex(capIndex);
    this.capGeo.setDrawRange(0, 0);
    this.cap = new THREE.Mesh(this.capGeo, this.material);
    this.cap.frustumCulled = false;
    this.cap.renderOrder = 2;
    this.group.add(this.cap);

    const exitGeo = new THREE.BufferGeometry();
    const ep = new THREE.BufferAttribute(new Float32Array(12), 3);
    const ed = new THREE.BufferAttribute(new Float32Array(4), 1);
    exitGeo.setAttribute('position', ep);
    exitGeo.setAttribute(
      'uv',
      new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2),
    );
    exitGeo.setAttribute('aDepth', ed);
    exitGeo.setIndex([0, 2, 1, 1, 2, 3]);
    this.exitAttrs = { pos: ep, depth: ed };
    this.exitQuad = new THREE.Mesh(exitGeo, this.material);
    this.exitQuad.frustumCulled = false;
    this.exitQuad.renderOrder = 2;
    this.exitQuad.visible = false;
    this.group.add(this.exitQuad);
    this.group.add(this.buildFeeder(cfg));

    const lockGeo = new THREE.BufferGeometry();
    const lp = new THREE.BufferAttribute(new Float32Array(12), 3);
    const ld = new THREE.BufferAttribute(new Float32Array(4), 1);
    lockGeo.setAttribute('position', lp);
    lockGeo.setAttribute(
      'uv',
      new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2),
    );
    lockGeo.setAttribute('aDepth', ld);
    lockGeo.setIndex([0, 2, 1, 1, 2, 3]);
    this.lockAttrs = { pos: lp, depth: ld };
    this.lockQuad = new THREE.Mesh(lockGeo, this.material);
    this.lockQuad.frustumCulled = false;
    this.lockQuad.renderOrder = 2;
    this.group.add(this.lockQuad);
  }

  update({ cfg, time }: Frame): void {
    applyWater(this.material, cfg.look, time);

    this.updateLockWater(cfg);
    const prof = this.game.lockRun.profile();
    const water = this.game.lockRun.water;
    if (!prof || water.state === 'closed') {
      this.geo.setDrawRange(0, 0);
      this.capGeo.setDrawRange(0, 0);
      this.exitQuad.visible = false;
      this.surfaceY = [];
      return;
    }
    this.updateExit(prof);
    const samples = prof.samples;
    const count = Math.min(prof.wetCount, Math.floor(water.fill) + 2, MAX_SAMPLES);
    const hw = prof.canal.width / 2;
    // One height from end to end: still water is level.
    const y = prof.level + WATER_LIFT;
    const stoneFrom = prof.connected
      ? samples.length - this.game.site.map.outflow.length
      : Infinity;
    this.surfaceY = new Array<number>(count);
    let v = 0;
    for (let i = 0; i < count; i++) {
      const p = samples[i] as { x: number; z: number };
      const a = samples[Math.max(0, i - 1)] as { x: number; z: number };
      const b = samples[Math.min(count - 1, i + 1)] as { x: number; z: number };
      let tx = b.x - a.x;
      let tz = b.z - a.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      const d = prof.depth[i] as number;
      const full = hw + d * prof.canal.bankRun * 0.95;
      // The outflow canal is lined in stone on both banks, so the water stops at the stone.
      const half = i >= stoneFrom ? Math.min(full, wallOffset(prof.canal) - 0.08) : full;
      this.surfaceY[i] = y;
      if (i > 0) v += Math.hypot(p.x - a.x, p.z - a.z);
      const seen = sheen(prof, i);
      // On an earth bank the water's edge runs up and down the slope; against stone, only up.
      const run = i >= stoneFrom ? 0 : prof.canal.bankRun;
      ACROSS.forEach((u, k) => {
        const at = vertexAt(i, k);
        const off = half * (1 - 2 * u);
        this.pos.set([p.x + nx * off, y, p.z + nz * off], at * 3);
        this.uv.set([u, v], at * 2);
        this.depth[at] = seen;
        const out = k === 0 ? 1 : k === 4 ? -1 : 0;
        this.swell.set([nx * run * out, nz * run * out, Math.abs(out)], at * 3);
      });
    }
    this.geo.setDrawRange(0, Math.max(0, count - 1) * 24);
    for (const name of ['position', 'uv', 'aDepth', 'aSwell']) {
      (this.geo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }

    this.updateCap(samples, prof, count);
  }

  /** The lock chamber always holds water, at the lock's level. */
  private updateLockWater(cfg: Config): void {
    const lock = this.game.site.map.lock;
    const y = this.game.site.map.H + 0.02;
    const fx = lock.dir.x;
    const fz = lock.dir.z;
    const sx = fz;
    const sz = -fx;
    const hl = LOCK_WATER_END;
    const hwid = 1.65;
    const corners: Array<[number, number]> = [
      [-hl, -hwid],
      [-hl, hwid],
      [hl, -hwid],
      [hl, hwid],
    ];
    corners.forEach(([f, side], i) => {
      this.lockAttrs.pos.setXYZ(
        i,
        lock.pos.x + fx * f + sx * side,
        y,
        lock.pos.z + fz * f + sz * side,
      );
      this.lockAttrs.depth.setX(i, cfg.canal.depth);
    });
    this.lockAttrs.pos.needsUpdate = true;
    this.lockAttrs.depth.needsUpdate = true;
    this.lockQuad.visible = true;
  }

  /** Water between the gates and the dug canal, so there is no dry gap when the weir opens. */
  private updateExit(prof: WaterProfile): void {
    const lock = this.game.site.map.lock;
    const d0 = prof.depth[0] as number;
    const half = prof.canal.width / 2 + d0 * prof.canal.bankRun * 0.95;
    const y = prof.level + WATER_LIFT;
    const fx = lock.dir.x;
    const fz = lock.dir.z;
    const sx = fz;
    const sz = -fx;
    const corners: Array<[number, number]> = [
      [LOCK_WATER_END, -half],
      [LOCK_WATER_END, half],
      [EXIT_WATER_END, -half],
      [EXIT_WATER_END, half],
    ];
    corners.forEach(([f, side], i) => {
      this.exitAttrs.pos.setXYZ(
        i,
        lock.pos.x + fx * f + sx * side,
        y,
        lock.pos.z + fz * f + sz * side,
      );
      this.exitAttrs.depth.setX(i, d0 * (prof.shown[0] as number));
    });
    this.exitAttrs.pos.needsUpdate = true;
    this.exitAttrs.depth.needsUpdate = true;
    this.exitQuad.visible = true;
  }

  /** The supply canal from the map edge to the lock. It is always full and its ripples flow toward the lock. */
  private buildFeeder(cfg: Config): THREE.Mesh {
    const pts = this.game.site.map.feeder;
    const n = pts.length;
    const d = cfg.canal.depth;
    // The supply canal is lined in stone, so the water stops at the stone's face.
    const half = Math.min(
      cfg.canal.width / 2 + d * cfg.canal.bankRun * 0.95,
      wallOffset(cfg.canal) - 0.08,
    );
    const y = this.game.site.map.H + 0.02;
    const pos = new Float32Array(n * 2 * 3);
    const uv = new Float32Array(n * 2 * 2);
    const depth = new Float32Array(n * 2).fill(d);
    const index: number[] = [];
    let v = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i] as { x: number; z: number };
      const a = pts[Math.max(0, i - 1)] as { x: number; z: number };
      const b = pts[Math.min(n - 1, i + 1)] as { x: number; z: number };
      let tx = b.x - a.x;
      let tz = b.z - a.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      pos.set([p.x + nx * half, y, p.z + nz * half, p.x - nx * half, y, p.z - nz * half], i * 6);
      if (i > 0) v += Math.hypot(p.x - a.x, p.z - a.z);
      uv.set([0, v, 1, v], i * 4);
      if (i < n - 1) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
    geo.setIndex(index);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }

  private updateCap(
    samples: ReadonlyArray<{ x: number; z: number }>,
    prof: WaterProfile,
    count: number,
  ): void {
    // No cap once the water has run off the end of the outflow canal at the map edge.
    if (count < 2 || (prof.connected && count >= prof.bed.length)) {
      this.capGeo.setDrawRange(0, 0);
      return;
    }
    const i = count - 1;
    const p = samples[i] as { x: number; z: number };
    const a = samples[i - 1] as { x: number; z: number };
    let tx = p.x - a.x;
    let tz = p.z - a.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;
    const d = prof.depth[i] as number;
    const half = prof.canal.width / 2 + d * prof.canal.bankRun * 0.95;
    const y = prof.level + WATER_LIFT;
    const seen = sheen(prof, i);
    const v = this.uv[i * 4 + 1] as number;
    this.capPos.set([p.x, y, p.z], 0);
    this.capUv.set([0.5, v], 0);
    this.capDepth[0] = seen;
    for (let k = 0; k <= CAP_SEGMENTS; k++) {
      const phi = (Math.PI * k) / CAP_SEGMENTS;
      const dx = nx * Math.cos(phi) + tx * Math.sin(phi);
      const dz = nz * Math.cos(phi) + tz * Math.sin(phi);
      this.capPos.set([p.x + dx * half, y, p.z + dz * half], (k + 1) * 3);
      this.capUv.set([0, v], (k + 1) * 2);
      this.capDepth[k + 1] = seen;
    }
    this.capGeo.setDrawRange(0, CAP_SEGMENTS * 3);
    for (const name of ['position', 'uv', 'aDepth']) {
      (this.capGeo.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    this.capGeo.dispose();
    this.geo.dispose();
    this.lockQuad.geometry.dispose();
    this.material.dispose();
  }
}
