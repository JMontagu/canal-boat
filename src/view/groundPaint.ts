import * as THREE from 'three';
import type { Config } from '../core/config';
import { sunlit } from './sunlit';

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

/** The towpath painted over `col`, where `tow` is how far across its track the point lies, 0 to 1. */
export const TOWPATH_GLSL = /* glsl */ `
#define STONE_CELL ${STONE_CELL.toFixed(3)}
uniform vec3 uTow;
uniform float uStones;
uniform vec2 uStoneSeed;
${STONES_GLSL}
// Muddy trodden earth with field stones, one even width, blending softly into the earth and grass
// either side. It covers the village path where they meet.
vec3 towed(vec3 col, float tow, float dab) {
  float t = tow + (softNoise(vLand.xz / 0.9) - 0.5) * 0.2 + (dab - 0.5) * 0.12;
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
  return col;
}
`;

/** Where the map's seed places the towpath's stones. */
export const stoneSeed = (into: THREE.Vector2, seed: number): THREE.Vector2 =>
  into.set((seed % 97) * 13.1, (seed % 89) * 7.7);

/** What the built-up ground of a bridge is painted with, the same as the land's. */
const EARTH = {
  uSoil: { value: new THREE.Color() },
  uPath: { value: new THREE.Color() },
  uTow: { value: new THREE.Color() },
  uStones: { value: 0 },
  uStoneSeed: { value: new THREE.Vector2() },
};

/** Paint the bridges' ground by the settings and, when given, the map's seed. */
export function paintEarth(cfg: Pick<Config, 'look' | 'towpath'>, seed?: number): void {
  EARTH.uSoil.value.set(cfg.look.soil);
  EARTH.uPath.value.set(cfg.look.pathColor);
  EARTH.uTow.value.set(cfg.look.towpathColor);
  EARTH.uStones.value = cfg.towpath.stones;
  if (seed !== undefined) stoneSeed(EARTH.uStoneSeed.value, seed);
}

const made = new Map<THREE.Side, THREE.MeshLambertMaterial>();

/**
 * The material of earth a bridge builds: bare soil, with the village path and the towpath painted
 * on as they are on the land. Its geometry says where with `aPath` and `aTow` (see `onEarth`).
 */
export function earthMaterial(side: THREE.Side = THREE.DoubleSide): THREE.MeshLambertMaterial {
  let found = made.get(side);
  if (!found) {
    found = sunlit(new THREE.MeshLambertMaterial({ side }), {
      name: 'built-earth',
      uniforms: EARTH,
      vertexDecl:
        'attribute float aPath;\nattribute float aTow;\nattribute float aFade;\nvarying float vPath;\nvarying float vTow;\nvarying float vFade;',
      vertexBegin: '#include <begin_vertex>\nvPath = aPath;\nvTow = aTow;\nvFade = aFade;',
      fragmentDecl: `uniform vec3 uSoil;\nuniform vec3 uPath;\nvarying float vPath;\nvarying float vTow;\nvarying float vFade;\n${TOWPATH_GLSL}`,
      color: `
{
  float dab = texture2D(uBrush, vLand.xz / 9.0).r;
  // Where it gives way to the land it breaks up raggedly, in dabs, and never along a ruled edge.
  float ragged = 0.5 + 1.7 * (softNoise(vLand.xz / 2.0) - 0.5) + 0.35 * (dab - 0.5);
  if (vFade < clamp(ragged, 0.02, 0.98)) discard;
  float worn = smoothstep(0.15, 0.75, vPath + 0.35 * (dab - 0.5));
  vec3 col = mix(uSoil, uPath, worn);
  diffuseColor.rgb = brushed(towed(col, vTow, dab), vLand.xz);
}`,
    });
    made.set(side, found);
  }
  return found;
}

/**
 * Say where the paths lie on `geo`, from each corner's place: how worn by the village path (0 to 1),
 * how far across the towpath's track (off it below 0 or above 1.2), and how much of it is there
 * (1) or has given way to the land beneath (0).
 */
export function onEarth(
  geo: THREE.BufferGeometry,
  path: (x: number, z: number) => number = () => 0,
  tow: (x: number, z: number) => number = () => -1,
  fade: (x: number, z: number) => number = () => 1,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const at = (of: (x: number, z: number) => number): THREE.BufferAttribute => {
    const out = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) out[i] = of(pos.getX(i), pos.getZ(i));
    return new THREE.BufferAttribute(out, 1);
  };
  geo.setAttribute('aPath', at(path));
  geo.setAttribute('aTow', at(tow));
  geo.setAttribute('aFade', at(fade));
  return geo;
}
