import { describe, expect, it } from 'vitest';
import { carveSample } from '../src/core/canal';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap, type Pt } from '../src/core/heightmap';
import {
  findFloatingBanks,
  planWalls,
  WallMask,
  wallOffset,
  type WallSeg,
} from '../src/core/retaining';
import { RevisedList } from '../src/core/revised';

const H = 6;

/**
 * Flat ground at the water level, tilted across the canal by `slope` between x0 and x1. The ground
 * rises toward +z. A canal is cut along z = 0, running toward +x, so its left bank (+1) is uphill.
 */
function terrain(slope: (x: number) => number): { hm: Heightmap; samples: Pt[] } {
  const hm = new Heightmap(193, 0.5);
  for (let iz = 0; iz < hm.n; iz++) {
    for (let ix = 0; ix < hm.n; ix++) {
      const x = hm.worldOf(ix);
      hm.original[hm.index(ix, iz)] = H + slope(x) * hm.worldOf(iz);
    }
  }
  hm.surface.set(hm.original);
  const cfg = DEFAULT_CONFIG;
  const samples: Pt[] = [];
  for (let x = -30; x <= 30; x += 0.5) {
    const p = { x, z: 0 };
    carveSample(hm, p, cfg.canal);
    samples.push(p);
  }
  return { hm, samples };
}

const cfg = cloneConfig(DEFAULT_CONFIG);

describe('findFloatingBanks', () => {
  it('finds nothing on level ground', () => {
    const { hm, samples } = terrain(() => 0);
    expect(findFloatingBanks(hm, samples, 0, samples.length, cfg, H)).toEqual([]);
  });

  it('finds nothing on a gentle slope the banks can follow', () => {
    const { hm, samples } = terrain(() => 0.03);
    expect(findFloatingBanks(hm, samples, 0, samples.length, cfg, H)).toEqual([]);
  });

  it('finds only the downhill bank on a side slope, with a deficit that grows with the slope', () => {
    const gentle = terrain(() => 0.12);
    const steep = terrain(() => 0.3);
    const a = findFloatingBanks(gentle.hm, gentle.samples, 0, gentle.samples.length, cfg, H);
    const b = findFloatingBanks(steep.hm, steep.samples, 0, steep.samples.length, cfg, H);
    expect(a.length).toBeGreaterThan(50);
    expect(a.every((s) => s.side === -1)).toBe(true);
    expect(b.every((s) => s.side === -1)).toBe(true);
    const mean = (xs: typeof a): number => xs.reduce((t, s) => t + s.deficit, 0) / xs.length;
    expect(mean(b)).toBeGreaterThan(mean(a));
    expect(mean(a)).toBeGreaterThan(cfg.canal.wallTolerance);
  });

  it('flips to the other bank when the slope tilts the other way', () => {
    const { hm, samples } = terrain(() => -0.25);
    const spots = findFloatingBanks(hm, samples, 0, samples.length, cfg, H);
    expect(spots.length).toBeGreaterThan(50);
    expect(spots.every((s) => s.side === 1)).toBe(true);
  });

  it('uses the tolerance: a higher one finds fewer banks', () => {
    const { hm, samples } = terrain(() => 0.1);
    const strict = findFloatingBanks(hm, samples, 0, samples.length, cfg, H);
    const loose = findFloatingBanks(
      hm,
      samples,
      0,
      samples.length,
      { ...cfg, canal: { ...cfg.canal, wallTolerance: 0.4 } },
      H,
    );
    expect(strict.length).toBeGreaterThan(0);
    expect(loose.length).toBe(0);
  });

  it('only looks at the samples it is asked about', () => {
    const { hm, samples } = terrain(() => 0.25);
    const some = findFloatingBanks(hm, samples, 20, 40, cfg, H);
    expect(some.length).toBeGreaterThan(0);
    for (const s of some) {
      expect(s.i).toBeGreaterThanOrEqual(20);
      expect(s.i).toBeLessThan(40);
    }
  });
});

describe('planWalls', () => {
  it('plans none on level ground', () => {
    const { hm, samples } = terrain(() => 0);
    expect(planWalls(hm, samples, 0, samples.length, cfg, H)).toEqual([]);
  });

  it('plans a continuous wall along the downhill bank only', () => {
    const { hm, samples } = terrain(() => 0.25);
    const walls = planWalls(hm, samples, 10, samples.length - 10, cfg, H);
    expect(walls.length).toBeGreaterThan(80);
    expect(walls.every((w) => w.side === -1)).toBe(true);
    const idx = walls.map((w) => w.i);
    for (let k = 1; k < idx.length; k++)
      expect((idx[k] as number) - (idx[k - 1] as number)).toBe(1);
    expect(idx[0]).toBe(9);
  });

  it('stands the wall up from below the low ground to a little above the water', () => {
    const { hm, samples } = terrain(() => 0.25);
    const walls = planWalls(hm, samples, 10, 100, cfg, H);
    for (const w of walls) {
      const p = samples[w.i] as Pt;
      const bed = hm.surfaceAt(p.x, p.z);
      expect(w.top).toBeCloseTo(bed + cfg.canal.depth + 0.2, 1);
      const outer = hm.surfaceAt(p.x, p.z - (wallOffset(cfg.canal) + 0.9));
      expect(w.bottom).toBeLessThan(outer);
      expect(w.bottom).toBeLessThan(bed);
    }
  });

  it('bridges a short gap between two floating stretches and extends each end a little', () => {
    const { hm, samples } = terrain((x) =>
      x < -10 || x > -8.5 ? (x > -20 && x < 0 ? 0.25 : 0) : 0,
    );
    const walls = planWalls(hm, samples, 0, samples.length, cfg, H);
    const idx = walls.map((w) => w.i);
    for (let k = 1; k < idx.length; k++)
      expect((idx[k] as number) - (idx[k - 1] as number)).toBe(1);
    const first = samples.findIndex((s) => s.x >= -20);
    expect(idx[0] as number).toBeLessThan(first);
    expect(idx[0] as number).toBeGreaterThanOrEqual(first - 3);
  });

  it('drops a single stray spot', () => {
    const { hm, samples } = terrain((x) => (Math.abs(x) < 0.3 ? 0.4 : 0));
    expect(planWalls(hm, samples, 0, samples.length, cfg, H).length).toBeLessThanOrEqual(6);
  });

  it('puts the wall just outside the water, at the same offset the stone banks use', () => {
    expect(wallOffset(cfg.canal)).toBeCloseTo(cfg.canal.width / 2 + 0.2);
  });

  it('plans again the same way for the same ground', () => {
    const a = terrain(() => 0.2);
    const b = terrain(() => 0.2);
    expect(planWalls(a.hm, a.samples, 0, 80, cfg, H)).toEqual(
      planWalls(b.hm, b.samples, 0, 80, cfg, H),
    );
  });
});

describe('wall mask', () => {
  const list = (...walls: WallSeg[]): RevisedList<WallSeg> => {
    const l = new RevisedList<WallSeg>();
    l.push(...walls);
    return l;
  };
  const left: WallSeg = { i: 4, side: 1, top: 7, bottom: 5, t0: 0 };
  const right: WallSeg = { i: 5, side: -1, top: 7, bottom: 5, t0: 0 };

  it('marks both samples a wall spans, bit 1 for the left bank and bit 2 for the right', () => {
    const m = new WallMask().of(list(left, right), 1, false);
    expect([...m.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [4, 1],
      [5, 3],
      [6, 2],
    ]);
  });

  it('leaves out walls that have not started yet', () => {
    const later = { ...right, t0: 5 };
    const mask = new WallMask();
    expect(mask.of(list(left, later), 1, true).has(6)).toBe(false);
    expect(mask.of(list(left, later), 6, true).get(6)).toBe(2);
  });

  it('keeps the same mask until the walls change, and rebuilds it while they rise', () => {
    const mask = new WallMask();
    const walls = list(left);
    const a = mask.of(walls, 1, false);
    expect(mask.of(walls, 9, false)).toBe(a);
    walls.push(right);
    const b = mask.of(walls, 9, false);
    expect(b).not.toBe(a);
    expect(b.get(6)).toBe(2);
    expect(mask.of(walls, 9, true)).not.toBe(b);
  });
});
