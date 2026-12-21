import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Heightmap, Pt } from '../core/heightmap';
import type { WornLine } from '../core/pathStretches';
import type { Frame, View } from './view';

const VERT_DECL = /* glsl */ `
attribute float aGround;
attribute vec2 aPath;
varying float vGround;
varying vec2 vPath;
varying vec3 vWPos;
`;

const FRAG_DECL = /* glsl */ `
uniform float uInterval;
uniform float uContourAlpha;
uniform vec3 uInk;
uniform vec3 uGrassLow;
uniform vec3 uGrassHigh;
uniform vec3 uSoil;
uniform vec3 uPath;
varying float vGround;
varying vec2 vPath;
varying vec3 vWPos;
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
{
  vec3 gn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
  float flatness = abs(gn.y);
  float n1 = vnoise(vWPos.xz * 0.35);
  float n2 = vnoise(vWPos.xz * 1.7);
  float hN = clamp((vGround - 3.0) / 9.0, 0.0, 1.0);
  vec3 grass = mix(uGrassLow, uGrassHigh, smoothstep(0.1, 0.9, hN + 0.35 * (n1 - 0.5)));
  grass *= 0.9 + 0.2 * n2;
  vec3 col = mix(uSoil * 0.9, grass, smoothstep(0.62, 0.82, flatness));
  float cutAmt = vGround - vWPos.y;
  // The village path: worn earth, ragged at the edges where the grass grows back over it. A scar
  // of an old line has the same shape, only fainter (vPath.y).
  float worn = smoothstep(0.15, 0.75, vPath.x + 0.25 * (n1 - 0.5) + 0.15 * (n2 - 0.5)) * vPath.y;
  col = mix(col, uPath * (0.88 + 0.22 * n2), worn);
  col = mix(col, uSoil * (0.85 + 0.3 * n2), smoothstep(0.02, 0.35, cutAmt));
  float c = vGround / uInterval;
  float w = fwidth(c);
  float f = abs(fract(c - 0.5) - 0.5);
  float line = (1.0 - smoothstep(0.0, max(w * 1.3, 1e-4), f)) * smoothstep(0.5, 0.2, w);
  diffuseColor.rgb = mix(col, uInk, line * uContourAlpha);
}
`;

/** How far the middle of the village path is worn into the ground. */
export const PATH_SINK = 0.05;

/**
 * How worn the ground is by the path at each grid vertex, as pairs: the track's shape (1 on it,
 * fading to 0 just past its edge) and the strength of the line that wears it most (1 for the path,
 * less for a scar). Only the grid near each line is visited.
 */
export function pathWear(hm: Heightmap, lines: readonly WornLine[], width: number): Float32Array {
  const n = hm.n;
  const out = new Float32Array(n * n * 2);
  const half = width / 2;
  const reach = half + 0.6;
  for (const { points: path, strength } of lines) wearLine(hm, out, path, strength, half, reach);
  return out;
}

function wearLine(
  hm: Heightmap,
  out: Float32Array,
  path: readonly Pt[],
  strength: number,
  half: number,
  reach: number,
): void {
  const n = hm.n;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1] as Pt;
    const b = path[i] as Pt;
    const x0 = Math.floor(hm.gridX(Math.min(a.x, b.x) - reach));
    const x1 = Math.floor(hm.gridX(Math.max(a.x, b.x) + reach)) + 1;
    const z0 = Math.floor(hm.gridX(Math.min(a.z, b.z) - reach));
    const z1 = Math.floor(hm.gridX(Math.max(a.z, b.z) + reach)) + 1;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz || 1;
    for (let iz = Math.max(0, z0); iz <= Math.min(n - 1, z1); iz++) {
      for (let ix = Math.max(0, x0); ix <= Math.min(n - 1, x1); ix++) {
        const px = hm.worldOf(ix);
        const pz = hm.worldOf(iz);
        const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.z) * abz) / len2));
        const d = Math.hypot(px - (a.x + abx * t), pz - (a.z + abz * t));
        const w = 1 - Math.min(1, Math.max(0, (d - half + 0.3) / 0.9));
        const k = (iz * n + ix) * 2;
        if (w * strength > (out[k] as number) * (out[k + 1] as number)) {
          out[k] = w;
          out[k + 1] = strength;
        }
      }
    }
  }
}

/**
 * The terrain is one mesh over the height grid. Edits touch the CPU grid; only the changed rows
 * are re-uploaded. Contours are drawn in the shader from the original ground height.
 */
export class TerrainMesh implements View {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly nrm: THREE.BufferAttribute;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly uniforms = {
    uInterval: { value: 0.5 },
    uContourAlpha: { value: 0 },
    uInk: { value: new THREE.Color('#3d3a33') },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
    uSoil: { value: new THREE.Color() },
    uPath: { value: new THREE.Color() },
  };
  private readonly wear: THREE.BufferAttribute;

  constructor(private readonly hm: Heightmap) {
    const n = hm.n;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(n * n * 3);
    const normals = new Float32Array(n * n * 3);
    const ground = new Float32Array(n * n);
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const i = iz * n + ix;
        positions[i * 3] = hm.worldOf(ix);
        positions[i * 3 + 1] = hm.surface[i] as number;
        positions[i * 3 + 2] = hm.worldOf(iz);
        ground[i] = hm.original[i] as number;
      }
    }
    const index = new Uint32Array((n - 1) * (n - 1) * 6);
    let k = 0;
    for (let iz = 0; iz < n - 1; iz++) {
      for (let ix = 0; ix < n - 1; ix++) {
        const a = iz * n + ix;
        const b = a + 1;
        const c = a + n;
        const d = c + 1;
        index.set([a, c, b, b, c, d], k);
        k += 6;
      }
    }
    this.pos = new THREE.BufferAttribute(positions, 3);
    this.nrm = new THREE.BufferAttribute(normals, 3);
    this.pos.setUsage(THREE.DynamicDrawUsage);
    this.nrm.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nrm);
    geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
    this.wear = new THREE.BufferAttribute(new Float32Array(n * n * 2), 2);
    geo.setAttribute('aPath', this.wear);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.updateNormals(0, 0, n - 1, n - 1);

    this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${VERT_DECL}\n#define PATH_SINK ${PATH_SINK.toFixed(3)}`,
        )
        .replace(
          '#include <begin_vertex>',
          // The path is worn a little into the ground.
          '#include <begin_vertex>\nvGround = aGround;\nvPath = aPath;\ntransformed.y -= ' +
            'PATH_SINK * aPath.x * aPath.y;\nvWPos = transformed;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
        .replace('#include <color_fragment>', FRAG_COLOR);
    };
    this.mesh = new THREE.Mesh(geo, this.material);
    // The terrain only receives shadows. Casting them onto itself puts a dark patch over every
    // stretch of flat ground, such as the village clearing, the lock and the dock.
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    hm.takeDirty();
  }

  /** Re-upload only the rows that changed since the last call. */
  sync(): void {
    const r = this.hm.takeDirty();
    if (!r) return;
    const n = this.hm.n;
    const x0 = Math.max(0, r.x0 - 1);
    const x1 = Math.min(n - 1, r.x1 + 1);
    const z0 = Math.max(0, r.z0 - 1);
    const z1 = Math.min(n - 1, r.z1 + 1);
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const i = iz * n + ix;
        this.pos.array[i * 3 + 1] = this.hm.surface[i] as number;
      }
    }
    this.updateNormals(x0, z0, x1, z1);
    const start = z0 * n * 3;
    const count = (z1 - z0 + 1) * n * 3;
    for (const attr of [this.pos, this.nrm]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(start, count);
      attr.needsUpdate = true;
    }
  }

  update({ cfg, contourAlpha }: Frame): void {
    this.sync();
    this.applyConfig(cfg, contourAlpha);
  }

  applyConfig(cfg: Config, contourAlpha: number): void {
    const u = this.uniforms;
    u.uInterval.value = cfg.contours.interval;
    u.uContourAlpha.value = contourAlpha * cfg.contours.opacity;
    u.uGrassLow.value.set(cfg.look.grassLow);
    u.uGrassHigh.value.set(cfg.look.grassHigh);
    u.uSoil.value.set(cfg.look.soil);
    u.uPath.value.set(cfg.look.pathColor);
    this.material.wireframe = cfg.map.wireframe;
  }

  /** Paint the village path, and the scars of its old lines, into the ground. */
  setPath(lines: readonly WornLine[], width: number): void {
    (this.wear.array as Float32Array).set(pathWear(this.hm, lines, width));
    this.wear.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }

  private updateNormals(x0: number, z0: number, x1: number, z1: number): void {
    const n = this.hm.n;
    const s = this.hm.surface;
    const sp = this.hm.spacing;
    const h = (ix: number, iz: number): number =>
      s[Math.min(n - 1, Math.max(0, iz)) * n + Math.min(n - 1, Math.max(0, ix))] as number;
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const dx = (h(ix + 1, iz) - h(ix - 1, iz)) / (2 * sp);
        const dz = (h(ix, iz + 1) - h(ix, iz - 1)) / (2 * sp);
        const len = Math.hypot(dx, 1, dz);
        const i = (iz * n + ix) * 3;
        this.nrm.array[i] = -dx / len;
        this.nrm.array[i + 1] = 1 / len;
        this.nrm.array[i + 2] = -dz / len;
      }
    }
    this.nrm.needsUpdate = true;
  }
}
