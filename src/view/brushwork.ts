import * as THREE from 'three';
import type { Config } from '../core/config';
import { mulberry32 } from '../core/noise';

/** Pixels across the brushwork texture, which tiles. */
const SIZE = 512;
const DABS = 5200;

/**
 * How far the dabs shift a colour at `look.brushStrength` 1. `fine` and `broad` weigh the two sizes
 * of dab; `warm` is how far red, green and blue move as a dab breaks toward ochre or umber.
 * `darkest` is the most a dab may darken the ground, so ink always reads on it.
 */
export const DAB = {
  tone: { fine: 0.35, broad: 0.31 },
  warmth: { fine: 0.5, broad: 0.6 },
  warm: [0.26, 0.05, -0.42],
  darkest: -0.12,
} as const;

/** How many units of land one tile of each size of dab covers, at `look.brushSize` 1. */
const DAB_TILE = { fine: 12, broad: 41 };
const MIN_SIZE = 0.05;

/** Shift and scale values to a mean of a half and a spread of 0.2, within 0 to 1. */
function level(a: Float32Array): Float32Array {
  const mean = a.reduce((s, v) => s + v, 0) / a.length;
  const sd = Math.sqrt(a.reduce((s, v) => s + (v - mean) ** 2, 0) / a.length) || 1;
  return a.map((v) => Math.min(1, Math.max(0, 0.5 + ((v - mean) / sd) * 0.2)));
}

/** Strokes of paint laid over one another: each dab's tone and warmth, streaked by its bristles. */
function paintDabs(rand: () => number): [Float32Array, Float32Array] {
  const tone = new Float32Array(SIZE * SIZE).fill(0.5);
  const warm = new Float32Array(SIZE * SIZE).fill(0.5);
  for (let k = 0; k < DABS; k++) {
    const length = 14 + rand() * 24;
    const width = 4 + rand() * 6;
    const angle = (rand() - 0.5) * 1.5 + (rand() < 0.25 ? 1.4 : 0);
    const cx = rand() * SIZE;
    const cy = rand() * SIZE;
    const t = rand();
    const w = rand();
    const phase = rand() * 9;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const rx = Math.ceil(Math.abs(ca) * length + Math.abs(sa) * width);
    const ry = Math.ceil(Math.abs(sa) * length + Math.abs(ca) * width);
    for (let y = -ry; y <= ry; y++) {
      for (let x = -rx; x <= rx; x++) {
        const u = (x * ca + y * sa) / length;
        const v = (-x * sa + y * ca) / width;
        const d = u * u * u * u + v * v;
        if (d > 1) continue;
        const bristle = 0.5 + 0.5 * Math.sin(v * 7 + phase + u * 1.3);
        const cover = Math.min(1, (1 - d) * 3) * (0.62 + 0.38 * bristle);
        const i = (Math.floor(cy + y + SIZE) % SIZE) * SIZE + (Math.floor(cx + x + SIZE) % SIZE);
        tone[i]! += (t + (bristle - 0.5) * 0.22 - tone[i]!) * cover;
        warm[i]! += (w - warm[i]!) * cover;
      }
    }
  }
  return [level(tone), level(warm)];
}

/** Soft cloudy noise that tiles, in four octaves. */
function softNoise(rand: () => number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  let amp = 1;
  for (const cells of [4, 8, 16, 32]) {
    const g = Array.from({ length: cells * cells }, () => rand());
    const at = (x: number, y: number): number => g[(y % cells) * cells + (x % cells)] as number;
    for (let y = 0; y < SIZE; y++) {
      const fy = (y / SIZE) * cells;
      const iy = Math.floor(fy);
      const v = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
      for (let x = 0; x < SIZE; x++) {
        const fx = (x / SIZE) * cells;
        const ix = Math.floor(fx);
        const u = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
        const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
        const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
        out[y * SIZE + x]! += amp * (a + (b - a) * v);
      }
    }
    amp /= 2;
  }
  return level(out);
}

let pixels: Uint8Array | null = null;

/**
 * The brushwork, painted once from a fixed seed: red is each dab's tone, green its warmth, and blue
 * a soft cloudy noise. Every channel averages a half, so far off it blurs to the plain colour
 * instead of flickering.
 */
export function brushPixels(): Uint8Array {
  if (pixels) return pixels;
  const rand = mulberry32(5);
  const [tone, warm] = paintDabs(rand);
  const soft = softNoise(rand);
  pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++)
    pixels.set([tone[i]! * 255, warm[i]! * 255, soft[i]! * 255, 255], i * 4);
  return pixels;
}

/** One channel of the brushwork at a point of the tile, from 0 to 1, as the shaders read it. */
function sampleAt(u: number, v: number, channel: 0 | 1 | 2): number {
  const px = brushPixels();
  const x = (u - Math.floor(u)) * SIZE - 0.5;
  const y = (v - Math.floor(v)) * SIZE - 0.5;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const at = (i: number, j: number): number =>
    px[(((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)) * 4 + channel]! / 255;
  const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * (x - ix);
  const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * (x - ix);
  return a + (b - a) * (y - iy);
}

/** The soft noise at a point of the tile, from 0 to 1. */
export const softAt = (u: number, v: number): number => sampleAt(u, v, 2);

/** The tone and warmth of the dab at a point on the land: the sum `brushed` does in the shader. */
export function dabAt(x: number, z: number, brushSize: number): { tone: number; warmth: number } {
  const size = Math.max(MIN_SIZE, brushSize);
  const fine = [x / (DAB_TILE.fine * size), z / (DAB_TILE.fine * size)] as const;
  const broad = [
    (x * 0.8 - z * 0.6) / (DAB_TILE.broad * size) + 0.37,
    (x * 0.6 + z * 0.8) / (DAB_TILE.broad * size) + 0.37,
  ] as const;
  const sum = (w: { fine: number; broad: number }, channel: 0 | 1): number =>
    (sampleAt(...fine, channel) - 0.5) * w.fine + (sampleAt(...broad, channel) - 0.5) * w.broad;
  return { tone: Math.max(sum(DAB.tone, 0), DAB.darkest), warmth: sum(DAB.warmth, 1) };
}

function brushTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(brushPixels(), SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Shared by every painted material, so one change repaints the whole world. */
export const BRUSH_UNIFORMS = {
  uBrush: { value: brushTexture() },
  uBrushStrength: { value: 1 },
  uBrushSize: { value: 1 },
};

/** Paint as strongly, and with as big a brush, as the look settings say. */
export function applyBrushwork(look: Config['look']): void {
  BRUSH_UNIFORMS.uBrushStrength.value = look.brushStrength;
  BRUSH_UNIFORMS.uBrushSize.value = Math.max(MIN_SIZE, look.brushSize);
}

const f = (n: number): string => n.toFixed(3);

/**
 * `brushed` breaks a colour into dabs at a point on the land: two sizes of dab, turned from each
 * other so the tile does not show. It is worked out from the place, never the screen, so the
 * brushwork stays put as the camera moves. At strength 0 it is the plain colour.
 */
export const BRUSH_GLSL = /* glsl */ `
uniform sampler2D uBrush;
uniform float uBrushStrength;
uniform float uBrushSize;
float softNoise(vec2 p) { return texture2D(uBrush, p).b; }
vec3 dabbed(vec3 color, float tone, float warmth) {
  return color * (1.0 + uBrushStrength * tone)
    * (1.0 + uBrushStrength * warmth * vec3(${DAB.warm.map(f).join(', ')}));
}
vec3 brushed(vec3 color, vec2 p) {
  vec2 turned = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
  vec2 fine = texture2D(uBrush, p / (${f(DAB_TILE.fine)} * uBrushSize)).rg - 0.5;
  vec2 broad = texture2D(uBrush, turned / (${f(DAB_TILE.broad)} * uBrushSize) + 0.37).rg - 0.5;
  float tone = max(fine.r * ${f(DAB.tone.fine)} + broad.r * ${f(DAB.tone.broad)}, ${f(DAB.darkest)});
  float warmth = fine.g * ${f(DAB.warmth.fine)} + broad.g * ${f(DAB.warmth.broad)};
  return dabbed(color, tone, warmth);
}
`;
