import { describe, expect, it } from 'vitest';
import type { PathBridge } from '../src/core/footpath';
import type { Pt } from '../src/core/heightmap';
import { bridgeSites, findCrossings, tangentAt } from '../src/core/pathCrossings';
import { levelWorks } from './helpers';

// A straight canal running east along z = 0, from x = -20 to 20, a sample every half unit.
const canal: Pt[] = Array.from({ length: 81 }, (_, i) => ({ x: -20 + i * 0.5, z: 0 }));
const line = (a: Pt, b: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => ({
    x: a.x + ((b.x - a.x) * i) / n,
    z: a.z + ((b.z - a.z) * i) / n,
  }));

describe('findCrossings (village-path AC-8, AC-9)', () => {
  it('finds a short crossing where the path runs square across the canal', () => {
    const path = line({ x: 2, z: -15 }, { x: 2, z: 15 }, 30);
    const [c, ...rest] = findCrossings(path, canal, 0, canal.length, levelWorks(canal), []);
    expect(rest).toHaveLength(0);
    expect(c?.kind).toBe('cross');
    // The points within the cut, z from -2 to 2.
    expect([c?.a, c?.b]).toEqual([13, 17]);
    expect(c?.side).toBe(-1);
    expect((canal[c?.kCross as number] as Pt).x).toBeCloseTo(2, 0);
    expect(((c?.k1 ?? 0) - (c?.k0 ?? 0)) * 0.5).toBeLessThanOrEqual(1);
  });

  it('finds a long crossing where the path runs along the canal and over it', () => {
    // At a shallow angle: 1 in 10 across the canal.
    const path = line({ x: -18, z: -2.5 }, { x: 18, z: 2.5 }, 36);
    const all = [{ x: -30, z: -2.5 }, ...path, { x: 30, z: 2.5 }];
    const [c] = findCrossings(all, canal, 0, canal.length, levelWorks(canal), []);
    expect(c?.kind).toBe('cross');
    expect(((c?.k1 ?? 0) - (c?.k0 ?? 0)) * 0.5).toBeGreaterThan(20);
  });

  it('calls a stretch swallowed from one side a bank stretch, with no crossing', () => {
    // The path dips into the cut from the south and comes back out to the south.
    const path = [
      ...line({ x: -15, z: -8 }, { x: -5, z: -1.5 }, 12),
      ...line({ x: -4, z: -1.5 }, { x: 4, z: -1.5 }, 8),
      ...line({ x: 5, z: -1.5 }, { x: 15, z: -8 }, 12),
    ];
    const [c] = findCrossings(path, canal, 0, canal.length, levelWorks(canal), []);
    expect(c?.kind).toBe('bank');
    expect(c?.kCross).toBeNull();
  });

  it('treats a canal that ends on the path as a crossing', () => {
    const short = canal.slice(0, 45); // ends at x = 2
    const path = line({ x: 2, z: -15 }, { x: 2, z: 15 }, 30);
    const path2 = [
      ...line({ x: -14, z: -8 }, { x: -8, z: 1 }, 10),
      ...line({ x: -7, z: 1 }, { x: 12, z: 1 }, 19),
    ];
    expect(findCrossings(path, short, 0, short.length, levelWorks(short), [])[0]?.kind).toBe(
      'cross',
    );
    // In from the south, along the end of the canal and off past it: still a crossing.
    expect(findCrossings(path2, short, 0, short.length, levelWorks(short), [])[0]?.kind).toBe(
      'cross',
    );
  });

  it('only counts the new line, and never a bridge deck already there', () => {
    const path = line({ x: 2, z: -15 }, { x: 2, z: 15 }, 30);
    // The line dug is the canal's west half: the path is not on it.
    expect(findCrossings(path, canal, 0, 30, levelWorks(canal), [])).toHaveLength(0);
    const bridge: PathBridge = {
      i: 44,
      at: { x: 2, z: 0 },
      dir: { x: 1, z: 0 },
      halfSpan: 5.4,
      width: 3.2,
      level: 0,
      t0: 0,
    };
    expect(findCrossings(path, canal, 0, canal.length, levelWorks(canal), [bridge])).toHaveLength(
      0,
    );
  });

  it('finds each of several crossings, in order along the path', () => {
    // A path that zigzags across the canal three times.
    const path = [
      ...line({ x: -15, z: -10 }, { x: -10, z: 10 }, 20),
      ...line({ x: -9.5, z: 9 }, { x: 0, z: -10 }, 20),
      ...line({ x: 0.5, z: -9 }, { x: 10, z: 10 }, 20),
    ];
    const found = findCrossings(path, canal, 0, canal.length, levelWorks(canal), []);
    expect(found.map((c) => c.kind)).toEqual(['cross', 'cross', 'cross']);
    expect(found.map((c) => c.side)).toEqual([-1, 1, -1]);
    for (let i = 1; i < found.length; i++) {
      expect((found[i] as { a: number }).a).toBeGreaterThan((found[i - 1] as { b: number }).b);
    }
  });
});

describe('bridgeSites (village-path AC-8, AC-9)', () => {
  it('puts a short crossing’s bridge where the path crossed', () => {
    const path = line({ x: 2, z: -15 }, { x: 2, z: 15 }, 30);
    const [c] = findCrossings(path, canal, 0, canal.length, levelWorks(canal), []);
    const k = bridgeSites(c!, canal, 0, canal.length, 3.2)[0] as number;
    expect((canal[k] as Pt).x).toBeCloseTo(2, 0);
  });

  it('puts a long crossing’s bridge where the canal is straightest, near the middle', () => {
    // A canal that bends sharply at x = -10, then runs straight.
    const bent: Pt[] = [
      ...Array.from({ length: 20 }, (_, i) => ({ x: -10, z: -10 + i * 0.5 })),
      ...canal.slice(20),
    ];
    const path = [
      { x: -30, z: 1 },
      ...line({ x: -12, z: -6 }, { x: -10, z: 1 }, 7),
      ...line({ x: -9, z: 1 }, { x: 18, z: 1 }, 27),
      { x: 30, z: 1 },
    ];
    const [c] = findCrossings(path, bent, 0, bent.length, levelWorks(bent), []);
    const k = bridgeSites(c!, bent, 0, bent.length, 3.2)[0] as number;
    const t = tangentAt(bent, k);
    expect(Math.abs(t.z)).toBeLessThan(0.01);
    expect((bent[k] as Pt).x).toBeGreaterThan(-6);
  });

  it('offers only samples of the new line', () => {
    const path = line({ x: 2, z: -15 }, { x: 2, z: 15 }, 30);
    const [c] = findCrossings(path, canal, 40, canal.length, levelWorks(canal), []);
    for (const k of bridgeSites(c!, canal, 40, canal.length, 3.2)) {
      expect(k).toBeGreaterThanOrEqual(40);
      expect(k).toBeLessThan(canal.length);
    }
  });
});
