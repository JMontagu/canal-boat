import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import {
  GRASS_GONE_SLOPE,
  grassFade,
  grassShare,
  scatterGrass,
  slopeAt,
  type Tuft,
} from '../src/core/grass';
import { SOIL_FLATNESS, flatnessOf } from '../src/core/soil';
import { sharedMap } from './helpers';

const nature = DEFAULT_CONFIG.nature;
const map = sharedMap(7);
const tufts = scatterGrass(map.hm, map.seed, nature);

/** Tufts per square unit of ground whose slope is within [lo, hi), sampled on a grid. */
function densityOn(field: readonly Tuft[], lo: number, hi: number): number {
  const cell = 0.5;
  const half = map.hm.halfExtent - 1;
  const counts = new Map<string, number>();
  for (const t of field) {
    const k = `${Math.floor(t.x / cell)},${Math.floor(t.z / cell)}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let area = 0;
  let found = 0;
  for (let z = -half; z < half - cell; z += cell) {
    for (let x = -half; x < half - cell; x += cell) {
      const s = slopeAt(map.hm, x + cell / 2, z + cell / 2);
      if (s < lo || s >= hi) continue;
      area += cell * cell;
      found += counts.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? 0;
    }
  }
  return area > 0 ? found / area : NaN;
}

describe('nature-and-clearing AC-13: grass over the open land', () => {
  it('follows the seed: the same seed grows the same tufts, another seed others', () => {
    expect(scatterGrass(map.hm, map.seed, nature)).toEqual(tufts);
    const other = scatterGrass(map.hm, map.seed + 1, nature);
    expect(other.slice(0, 50)).not.toEqual(tufts.slice(0, 50));
  });

  it('grows thick on flat ground, at about the density', () => {
    const flat = densityOn(tufts, 0, 0.1);
    expect(flat).toBeGreaterThan(nature.grassDensity * 0.75);
    expect(flat).toBeLessThan(nature.grassDensity * 1.1);
  });

  it('thins as the ground steepens', () => {
    const flat = densityOn(tufts, 0, 0.1);
    const steeper = densityOn(tufts, 0.45, 0.6);
    expect(steeper).toBeLessThan(flat * 0.6);
    expect(grassShare(0.1, nature.grassSlope)).toBe(1);
    let last = 1;
    for (let s = 0; s <= 1; s += 0.02) {
      const share = grassShare(s, nature.grassSlope);
      expect(share).toBeLessThanOrEqual(last);
      last = share;
    }
  });

  it('has no tuft where the terrain shows bare soil', () => {
    // The soil starts to show below the "grass" flatness; the last tuft has gone by then.
    expect(flatnessOf(GRASS_GONE_SLOPE)).toBeCloseTo(SOIL_FLATNESS.grass, 6);
    expect(grassShare(GRASS_GONE_SLOPE, nature.grassSlope)).toBe(0);
    for (const t of tufts) expect(slopeAt(map.hm, t.x, t.z)).toBeLessThan(GRASS_GONE_SLOPE);
  });

  it('grows under and among the trees and wildflowers', () => {
    const near = (p: { x: number; z: number }, r: number): boolean =>
      tufts.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < r);
    const flatTrees = map.trees.filter((t) => slopeAt(map.hm, t.x, t.z) < 0.15);
    expect(flatTrees.length).toBeGreaterThan(5);
    expect(flatTrees.filter((t) => near(t, 0.8)).length).toBeGreaterThan(flatTrees.length * 0.8);
    expect(map.flowers.filter((f) => near(f, 0.8)).length).toBeGreaterThan(
      map.flowers.length * 0.8,
    );
  });

  it('grows none at zero density, and more with more', () => {
    expect(scatterGrass(map.hm, map.seed, { ...nature, grassDensity: 0 })).toEqual([]);
    const more = scatterGrass(map.hm, map.seed, {
      ...nature,
      grassDensity: nature.grassDensity * 2,
    });
    expect(more.length).toBeGreaterThan(tufts.length * 1.7);
  });
});

describe('nature-and-clearing AC-16: grass thins with distance from the camera', () => {
  const { grassNear: near, grassFar: far } = nature;

  it('draws every tuft whole up to the near distance, and none from the far one', () => {
    for (const rank of [0, 0.3, 0.7, 0.999]) {
      expect(grassFade(0, rank, near, far)).toBe(1);
      expect(grassFade(near, rank, near, far)).toBe(1);
      expect(grassFade(far, rank, near, far)).toBe(0);
      expect(grassFade(far * 2, rank, near, far)).toBe(0);
    }
  });

  it('thins between them: fewer tufts the further away, the highest ranks going first', () => {
    const ranks = Array.from({ length: 200 }, (_, i) => i / 200);
    const shown = (d: number): number =>
      ranks.reduce((sum, r) => sum + grassFade(d, r, near, far), 0) / ranks.length;
    let last = 1;
    for (let d = near; d <= far; d += 2) {
      const s = shown(d);
      expect(s).toBeLessThanOrEqual(last + 1e-9);
      last = s;
    }
    const mid = (near + far) / 2;
    expect(shown(mid)).toBeGreaterThan(0.3);
    expect(shown(mid)).toBeLessThan(0.7);
    expect(grassFade(mid, 0.9, near, far)).toBeLessThan(grassFade(mid, 0.1, near, far));
  });

  it('fades each tuft over a span rather than popping', () => {
    for (const rank of [0.1, 0.5, 0.9]) {
      for (let d = near; d < far; d += 0.25) {
        const step = Math.abs(grassFade(d + 0.25, rank, near, far) - grassFade(d, rank, near, far));
        expect(step).toBeLessThan(0.15);
      }
    }
  });

  it('places the tufts from the seed and settings alone, so the camera never moves them', () => {
    // The scatter takes no camera; drawing them near or far only scales them in place.
    expect(scatterGrass.length).toBe(3);
    expect(
      scatterGrass(map.hm, map.seed, { ...nature, grassNear: 5, grassFar: 9 } as typeof nature),
    ).toEqual(tufts);
  });
});
