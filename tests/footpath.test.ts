import { describe, expect, it } from 'vitest';
import { deckEnds, FootPath, onDeck } from '../src/core/footpath';

const bridge = { at: { x: 1, z: 2 }, dir: { x: 1, z: 0 }, halfSpan: 5, width: 3 };

describe('footpath', () => {
  it('keeps its own copy of the path', () => {
    const pts = [{ x: 0, z: 0 }];
    const f = new FootPath(pts);
    f.points[0]!.x = 5;
    expect(pts[0]!.x).toBe(0);
    expect(f.revision).toBe(0);
    expect(f.bridges).toEqual([]);
  });

  it('puts the deck ends across the canal, the given side first', () => {
    // The canal runs east; its left is +z.
    expect(deckEnds(bridge, 1)).toEqual([
      { x: 1, z: 7 },
      { x: 1, z: -3 },
    ]);
    expect(deckEnds(bridge, -1)[0]).toEqual({ x: 1, z: -3 });
  });

  it('knows the deck: its span across the canal and its width along it', () => {
    expect(onDeck({ x: 1, z: 6.9 }, bridge)).toBe(true);
    expect(onDeck({ x: 2.4, z: 2 }, bridge)).toBe(true);
    expect(onDeck({ x: 2.6, z: 2 }, bridge)).toBe(false);
    expect(onDeck({ x: 1, z: 7.2 }, bridge)).toBe(false);
    expect(onDeck({ x: 1, z: 7.2 }, bridge, 0.5)).toBe(true);
  });
});
