import type { Config } from './config';
import type { Heightmap } from './heightmap';
import { createNoise2D, mulberry32 } from './noise';
import { SOIL_FLATNESS, slopeOf } from './soil';

/** One tuft of grass: where it stands, what shapes it, and its rank for thinning with distance. */
export interface Tuft {
  x: number;
  z: number;
  /** Chooses its size, lean and shade, so a seed always grows the same tuft. */
  seed: number;
  /** From 0 to 1. Far from the camera, the tufts of higher rank go first. */
  rank: number;
}

export type GrassCfg = Pick<
  Config['nature'],
  'grassDensity' | 'grassSlope' | 'grassSize' | 'grassNear' | 'grassFar'
>;

/** The slope at which the terrain starts to show bare soil, where the last tuft has gone. */
export const GRASS_GONE_SLOPE = slopeOf(SOIL_FLATNESS.grass);

/** How steep the ground is at a point, as a rise over a run, over one grid step. */
export function slopeAt(hm: Heightmap, x: number, z: number): number {
  const e = hm.spacing;
  const dx = (hm.groundAt(x + e, z) - hm.groundAt(x - e, z)) / (2 * e);
  const dz = (hm.groundAt(x, z + e) - hm.groundAt(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

/**
 * The share of tufts that grow on ground of this slope: all of them up to `grassSlope`, thinning
 * to none where the terrain starts to show bare soil.
 */
export function grassShare(slope: number, grassSlope: number): number {
  const from = Math.min(grassSlope, GRASS_GONE_SLOPE * 0.999);
  if (slope <= from) return 1;
  if (slope >= GRASS_GONE_SLOPE) return 0;
  const t = (slope - from) / (GRASS_GONE_SLOPE - from);
  return 1 - t * t * (3 - 2 * t);
}

/**
 * Every tuft on the map, from the seed and the settings alone: a jittered grid at the density,
 * thinned by slope and, a little, by a slow noise so the land does not look combed. It ignores
 * the works: what is bare is worked out from the site as it is now (`bareGround`).
 */
export function scatterGrass(
  hm: Heightmap,
  seed: number,
  cfg: Pick<GrassCfg, 'grassDensity' | 'grassSlope'>,
): Tuft[] {
  if (cfg.grassDensity <= 0) return [];
  const rand = mulberry32(seed * 6151 + 83);
  const patchy = createNoise2D(seed * 59 + 17);
  const step = 1 / Math.sqrt(cfg.grassDensity);
  const half = hm.halfExtent - 0.5;
  const out: Tuft[] = [];
  for (let gz = -half; gz < half; gz += step) {
    for (let gx = -half; gx < half; gx += step) {
      const x = gx + rand() * step;
      const z = gz + rand() * step;
      const roll = rand();
      const tuftSeed = Math.floor(rand() * 1e6);
      const rank = rand();
      if (Math.abs(x) > half || Math.abs(z) > half) continue;
      const keep =
        grassShare(slopeAt(hm, x, z), cfg.grassSlope) *
        (0.8 + 0.2 * (0.5 + 0.5 * patchy(x * 0.11, z * 0.11)));
      if (roll < keep) out.push({ x, z, seed: tuftSeed, rank });
    }
  }
  return out;
}

/** A tuft's own shape, from its seed: its height, how far its blades lean, and its shade. */
export function tuftParams(seed: number): {
  size: number;
  lean: number;
  angle: number;
  shade: number;
} {
  const rand = mulberry32(seed);
  return {
    size: 0.7 + rand() * 0.6,
    lean: 0.25 + rand() * 0.35,
    angle: rand() * Math.PI * 2,
    shade: rand() - 0.5,
  };
}

/** How much of the way the fade with distance is: 1 at `near` or closer, 0 at `far` or beyond. */
export function nearness(dist: number, near: number, far: number): number {
  if (far <= near) return dist <= near ? 1 : 0;
  return Math.min(1, Math.max(0, (far - dist) / (far - near)));
}

/**
 * How large a tuft of `rank` is drawn, `dist` from the camera: 1 up to `near`, then, as the
 * distance grows, the tufts of highest rank shrink away first, each over a short span rather than
 * popping, until none is left at `far`. The grass shader does the same sum.
 */
export function grassFade(dist: number, rank: number, near: number, far: number): number {
  const share = nearness(dist, near, far);
  const from = rank * 0.9;
  const t = Math.min(1, Math.max(0, (share - from) / 0.1));
  return t * t * (3 - 2 * t);
}

/**
 * True if a tuft of `rank` shows at all where the fade has `share` left (`nearness`): the rest are
 * drawn at size 0, so they need not be drawn.
 */
export const tuftShows = (rank: number, share: number): boolean => rank * 0.9 < share;
