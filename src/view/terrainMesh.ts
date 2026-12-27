import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Heightmap } from '../core/heightmap';
import type { WornLine } from '../core/pathStretches';
import { pathWear } from '../core/pathWear';
import { CONTOUR_LIFT } from '../core/sheetContours';
import { SOIL_FLATNESS } from '../core/soil';
import { sunlit } from './sunlit';
import type { Frame, View } from './view';

/** How many units of land one tile of the noise that the grass's colour wanders by covers. */
export const GRASS_WANDER = 70;

/**
 * The grass's colour at a point before the brushwork, from the original ground height there: the
 * low-to-high gradient, wandering a little by the soft noise there. The terrain and the grass tufts share it, and brush it
 * the same way, so a tuft is the colour it stands on. Needs `BRUSH_GLSL`.
 */
export const GRASS_GLSL = /* glsl */ `
vec3 grassColor(float soft, float ground, vec3 low, vec3 high) {
  float hN = clamp((ground - 3.0) / 9.0, 0.0, 1.0);
  float wander = uBrushStrength * 0.7 * (soft - 0.42);
  return mix(low, high, smoothstep(0.1, 0.9, hN + wander));
}
`;

/** Across a cell of this many units lies at most one of the towpath's stones. */
export const STONE_CELL = 0.42;

/**
 * Field stones half buried in the towpath's earth, at `q` on the land: scattered unevenly, of mixed
 * sizes, lit along one side and shaded along the other. Where a pixel is \`pix\` units, too big to
 * show them, they blend into a paler tone. They follow the map's seed, so they never move.
 */
const STONES_GLSL = /* glsl */ `
vec3 hash3(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
vec3 stony(vec3 earth, vec2 q, float pix) {
  vec3 pale = mix(earth, vec3(0.53, 0.49, 0.41), 0.65);
  float near = 1.0 - smoothstep(0.08, 0.22, pix);
  vec3 col = mix(earth, pale, uStones * 0.22 * (1.0 - near));
  if (near <= 0.0 || uStones <= 0.0) return col;
  vec2 g = q / STONE_CELL + uStoneSeed;
  vec2 cell = floor(g);
  float patchy = softNoise(q / 2.3);
  vec3 near3 = col;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      vec2 c = cell + vec2(float(i), float(j));
      vec3 h = hash3(c);
      vec3 h2 = hash3(c + 71.7);
      if (h.z > uStones * (0.35 + 1.1 * patchy)) continue;
      vec2 d = (g - c - 0.15 - 0.7 * h.xy) * STONE_CELL;
      float a = h2.x * 6.283;
      d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
      d.y *= 1.0 + 0.6 * h2.y;
      float radius = mix(0.045, 0.17, h2.z * h2.z);
      float e = max(pix * 0.7, 0.008);
      float body = 1.0 - smoothstep(radius - e, radius + e, length(d));
      // The earth's shadow round the side away from the sun.
      float rim = 1.0 - smoothstep(radius - e, radius + e, length(d + vec2(-0.025, 0.035)));
      near3 = mix(near3, earth * 0.62, rim * (1.0 - body));
      vec3 stone = mix(pale * 0.85, pale * 1.1, h2.y);
      near3 = mix(near3, stone, body);
    }
  }
  return mix(col, near3, near);
}
`;

/** Ground this level (rise over run) has no contour ink, and ground this steep has it in full. */
const CONTOUR_SLOPE = { bare: 0.004, inked: 0.015 };

const VERT_DECL = /* glsl */ `
attribute float aGround;
attribute vec2 aPath;
attribute float aHeaped;
attribute float aChannel;
attribute float aTow;
varying float vTow;
varying float vGround;
varying vec2 vPath;
varying float vFlat;
varying float vHeaped;
varying float vChannel;
`;

const FRAG_DECL = /* glsl */ `
#define STONE_CELL ${STONE_CELL.toFixed(3)}
#define CONTOUR_LIFT ${CONTOUR_LIFT.toFixed(3)}
#define LEVEL_BARE ${CONTOUR_SLOPE.bare.toFixed(4)}
#define LEVEL_INKED ${CONTOUR_SLOPE.inked.toFixed(4)}
#define SOIL_BARE ${SOIL_FLATNESS.bare.toFixed(3)}
#define SOIL_GRASS ${SOIL_FLATNESS.grass.toFixed(3)}
uniform float uInterval;
uniform float uContourAlpha;
uniform vec3 uInk;
uniform vec3 uGrassLow;
uniform vec3 uGrassHigh;
uniform vec3 uSoil;
uniform vec3 uPath;
uniform vec3 uTow;
uniform float uStones;
uniform vec2 uStoneSeed;
varying float vTow;
varying float vGround;
varying vec2 vPath;
varying float vFlat;
varying float vHeaped;
varying float vChannel;
${GRASS_GLSL}
${STONES_GLSL}
`;

const FRAG_COLOR = /* glsl */ `
{
  float dab = texture2D(uBrush, vLand.xz / 9.0).r;
  vec3 grass = grassColor(softNoise(vLand.xz / ${GRASS_WANDER.toFixed(1)}), vGround, uGrassLow, uGrassHigh);
  // Grass straggles down onto the bare soil of a steep slope, never soil up into the grass.
  vec3 col = mix(uSoil * 0.9, grass, smoothstep(SOIL_BARE, SOIL_GRASS, vFlat + 0.1 * dab));
  float cutAmt = vGround - vLand.y;
  // Earth heaped up is bare, and a path may run over it.
  col = mix(col, uSoil, max(smoothstep(0.02, 0.25, -cutAmt), smoothstep(0.2, 0.5, vHeaped)));
  // The village path: worn earth, ragged at the edges where the grass grows back over it. A scar
  // of an old line has the same shape, only fainter (vPath.y).
  float worn = smoothstep(0.15, 0.75, vPath.x + 0.35 * (dab - 0.5)) * vPath.y;
  col = mix(col, uPath, worn);
  // A canal's channel is always bare earth, even where its bed lies just where the land was.
  col = mix(col, uSoil, max(smoothstep(0.02, 0.35, cutAmt), smoothstep(0.2, 0.5, vChannel)));
  // The towpath: muddy trodden earth with field stones, one even width, blending softly into the
  // earth and grass either side. It covers the village path where they meet.
  float t = vTow + (softNoise(vLand.xz / 0.9) - 0.5) * 0.2 + (dab - 0.5) * 0.12;
  float track = smoothstep(-0.18, 0.16, t) * (1.0 - smoothstep(0.82, 1.2, t));
  if (track > 0.0) {
    float pix = length(fwidth(vLand.xz));
    vec3 trodden = uTow * (0.95 + 0.1 * dab);
    vec3 worked = stony(trodden, vLand.xz, pix);
    // Wet mud lies over it in patches, half covering some stones.
    float mud = smoothstep(0.48, 0.72, softNoise(vLand.xz / 1.4 + 3.1) + 0.2 * (dab - 0.5));
    worked = mix(worked, uTow * vec3(0.72, 0.67, 0.6), 0.55 * mud);
    col = mix(col, worked, track);
  }
  col = brushed(col, vLand.xz);
  float c = (vGround - CONTOUR_LIFT) / uInterval;
  float w = fwidth(c);
  float f = abs(fract(c - 0.5) - 0.5);
  float line = (1.0 - smoothstep(0.0, max(w * 1.3, 1e-4), f)) * smoothstep(0.5, 0.2, w);
  // Dead level ground at a contour's height would be all line, so the ink goes as the slope does.
  // The slope is over the land, not the screen, so zooming changes nothing.
  float slope = fwidth(vGround) / max(length(fwidth(vLand.xz)), 1e-6);
  line *= smoothstep(LEVEL_BARE, LEVEL_INKED, slope);
  diffuseColor.rgb = mix(col, uInk, line * uContourAlpha);
}
`;

/** Ground raised by more than this is an earthwork, and bare. */
const HEAPED = 0.02;
/** Earth heaped this high beside the cut is marked in full. */
const HEAPED_FULL = 0.5;

/** How far the middle of the village path is worn into the ground. */
export const PATH_SINK = 0.05;

/**
 * The terrain is one mesh over the height grid. Edits touch the CPU grid; only the changed rows
 * are re-uploaded. Contours are drawn in the shader from the original ground height.
 */
export class TerrainMesh implements View {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly nrm: THREE.BufferAttribute;
  private readonly material: THREE.MeshLambertMaterial;
  private readonly uniforms = {
    uInterval: { value: 0.5 },
    uContourAlpha: { value: 0 },
    uInk: { value: new THREE.Color('#3d3a33') },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
    uSoil: { value: new THREE.Color() },
    uPath: { value: new THREE.Color() },
    uTow: { value: new THREE.Color() },
    uStones: { value: 0 },
    uStoneSeed: { value: new THREE.Vector2() },
  };
  private readonly wear: THREE.BufferAttribute;
  /**
   * Where heaped earth meets the cut beside it, so a bank is bare right down to its bed: 0 to 1 by
   * how high it is heaped, so a slight bank fades into the grass.
   */
  private readonly heaped: THREE.BufferAttribute;
  /** How fully the ground is a canal's channel. */
  private readonly channel: THREE.BufferAttribute;
  /** Where the ground lies across a towpath's track. */
  private readonly towpath: THREE.BufferAttribute;

  constructor(
    private readonly hm: Heightmap,
    /** The map's seed, which places the towpath's stones. */
    seed = 0,
  ) {
    this.uniforms.uStoneSeed.value.set((seed % 97) * 13.1, (seed % 89) * 7.7);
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
    this.heaped = new THREE.BufferAttribute(new Float32Array(n * n), 1);
    this.heaped.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aHeaped', this.heaped);
    this.channel = new THREE.BufferAttribute(new Float32Array(hm.channel), 1);
    this.channel.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aChannel', this.channel);
    this.towpath = new THREE.BufferAttribute(new Float32Array(hm.towpath), 1);
    this.towpath.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTow', this.towpath);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.updateNormals(0, 0, n - 1, n - 1);
    this.updateHeaped(0, 0, n - 1, n - 1);

    this.material = sunlit(new THREE.MeshLambertMaterial(), {
      name: 'ground',
      uniforms: this.uniforms,
      vertexDecl: `${VERT_DECL}\n#define PATH_SINK ${PATH_SINK.toFixed(3)}`,
      // The path is worn a little into the ground.
      vertexBegin:
        '#include <begin_vertex>\nvGround = aGround;\nvPath = aPath;\nvHeaped = aHeaped;\nvChannel = aChannel;\nvTow = aTow;\nvFlat = normal.y;\ntransformed.y -= ' +
        'PATH_SINK * aPath.x * aPath.y;',
      fragmentDecl: FRAG_DECL,
      color: FRAG_COLOR,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    // After the trees and buildings, so the ground they hide is not painted.
    this.mesh.renderOrder = 1;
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
        this.channel.array[i] = this.hm.channel[i] as number;
        this.towpath.array[i] = this.hm.towpath[i] as number;
      }
    }
    this.updateNormals(x0, z0, x1, z1);
    this.updateHeaped(x0, z0, x1, z1);
    for (const attr of [this.heaped, this.channel, this.towpath]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(z0 * n, (z1 - z0 + 1) * n);
      attr.needsUpdate = true;
    }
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
    u.uTow.value.set(cfg.look.towpathColor);
    u.uStones.value = cfg.towpath.stones;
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

  private updateHeaped(x0: number, z0: number, x1: number, z1: number): void {
    const { n, surface, original } = this.hm;
    /** How far earth is heaped up (above 0) or cut away (below 0) at a grid point. */
    const worked = (ix: number, iz: number): number => {
      if (ix < 0 || iz < 0 || ix >= n || iz >= n) return 0;
      const d = (surface[iz * n + ix] as number) - (original[iz * n + ix] as number);
      return d > HEAPED || d < 0 ? d : 0;
    };
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) {
        const here = worked(ix, iz);
        let heap = Math.max(0, here);
        let meets = false;
        for (let dz = -1; dz <= 1 && here !== 0; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const there = worked(ix + dx, iz + dz);
            heap = Math.max(heap, there);
            meets ||= here * there < 0;
          }
        }
        this.heaped.array[iz * n + ix] = meets ? Math.min(1, heap / HEAPED_FULL) : 0;
      }
    }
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
