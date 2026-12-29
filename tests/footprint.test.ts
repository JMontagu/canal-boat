import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { band, cutDown, lineFootprint, rect } from '../src/core/footprint';
import type { PathBridge } from '../src/core/footpath';
import { edgeOf } from '../src/core/earthworks';

const line = Array.from({ length: 21 }, (_, i) => ({ x: i, z: 0 }));

describe('footprint: what the works cut down', () => {
  it('finds what is within the margin of a band, with the nearest point', () => {
    const items = [
      { x: 5, z: 2.4 },
      { x: 5, z: 3.6 },
      { x: 25, z: 0 },
      { x: 10, z: -1 },
    ];
    const found = cutDown([band(line, 2)], items, 1);
    expect(found.map((f) => f.index)).toEqual([0, 3]);
    expect(found[0]?.nearest).toEqual({ x: 5, z: 0 });
    expect(found[1]?.nearest).toEqual({ x: 10, z: 0 });
  });

  it('skips items it is told to, and finds nothing for an empty footprint', () => {
    const items = [
      { x: 5, z: 1 },
      { x: 6, z: 1 },
    ];
    expect(cutDown([band(line, 2)], items, 1, (i) => i === 0).map((f) => f.index)).toEqual([1]);
    expect(cutDown([], items, 1)).toEqual([]);
  });

  it('cuts down what stands on or near a bridge, falling away from its deck', () => {
    // A bridge over a canal running along x: its deck runs across, along z, 5 either way.
    const bridge = rect({ x: 0, z: 0 }, { x: 1, z: 0 }, 5, 1.5);
    const items = [
      { x: 1, z: 4.5 }, // on the abutment
      { x: 0, z: 5.3 }, // just beyond its end, within the margin
      { x: 2.5, z: 0 }, // beside the deck, beyond the margin
      { x: 0, z: 7 },
    ];
    const found = cutDown([bridge], items, 0.5);
    expect(found.map((f) => f.index)).toEqual([0, 1]);
    expect(found[0]?.nearest.x).toBeCloseTo(0, 9);
    expect(found[0]?.nearest.z).toBeCloseTo(4.5, 9);
    expect(found[1]?.nearest.z).toBeCloseTo(5, 9);
  });

  it('takes the nearest shape when several reach an item', () => {
    const found = cutDown([band(line, 1), band([{ x: 5, z: 3 }], 1)], [{ x: 5, z: 2.2 }], 0.5);
    expect(found[0]?.nearest).toEqual({ x: 5, z: 3 });
  });

  it('bridges AC-10: a line footprint is its cut, its bridges with their wings, and its new path', () => {
    const cfg = cloneConfig(DEFAULT_CONFIG);
    const bridge: PathBridge = {
      i: 10,
      at: { x: 10, z: 0 },
      dir: { x: 1, z: 0 },
      halfSpan: 5.4,
      width: 3.2,
      level: 0,
      t0: 0,
    };
    const before = [
      { x: 10, z: -20 },
      { x: 10, z: 20 },
    ];
    const after = [
      { x: 10, z: -20 },
      { x: 30, z: -10 },
      { x: 30, z: 10 },
      { x: 10, z: 20 },
    ];
    const fp = lineFootprint(
      line,
      { points: after, bridges: [bridge], banks: [], held: [], ramps: [] },
      before,
      cfg,
    );
    expect(fp.length).toBe(3);
    const cut = edgeOf(cfg.canal);
    const items = [
      { x: 3, z: cut - 0.1 }, // in the cut
      { x: 10, z: 5.2 }, // on the bridge's abutment, beyond the cut
      { x: 30.3, z: 0 }, // on the new stretch
      { x: 10, z: -15 }, // on the old path, which is not dug
      { x: 12.1, z: 5 }, // where a wing splays out beyond the deck’s width
      { x: 12.6, z: 5 }, // beyond even the splay
    ];
    expect(cutDown(fp, items, 0.2).map((f) => f.index)).toEqual([0, 1, 2, 4]);
    // Beside the arch, where the walls have not begun to splay, the same way out is clear of it.
    expect(cutDown([fp[1]!], [{ x: 12.1, z: 2 }], 0.2)).toEqual([]);
    expect(lineFootprint([], null, before, cfg)).toEqual([]);
  });
});
