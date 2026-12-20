import { describe, expect, it } from 'vitest';
import { Heightmap } from '../src/core/heightmap';

describe('Heightmap', () => {
  it('maps grid and world coordinates both ways', () => {
    const hm = new Heightmap(9, 1);
    expect(hm.worldOf(0)).toBe(-4);
    expect(hm.worldOf(8)).toBe(4);
    expect(hm.gridX(0)).toBe(4);
    expect(hm.halfExtent).toBe(4);
  });

  it('samples bilinearly', () => {
    const hm = new Heightmap(3, 1);
    hm.original[hm.index(1, 1)] = 2;
    hm.surface.set(hm.original);
    expect(hm.groundAt(0, 0)).toBe(2);
    expect(hm.groundAt(0.5, 0)).toBeCloseTo(1);
    expect(hm.groundAt(0.5, 0.5)).toBeCloseTo(0.5);
  });

  it('keeps original untouched when the surface changes', () => {
    const hm = new Heightmap(3, 1);
    hm.surface[4] = -1;
    expect(hm.original[4]).toBe(0);
    expect(hm.surfaceAt(0, 0)).toBe(-1);
  });

  it('merges dirty rectangles and clears them when taken', () => {
    const hm = new Heightmap(16, 1);
    hm.markDirty(2, 3, 4, 5);
    hm.markDirty(6, 1, 7, 2);
    expect(hm.takeDirty()).toEqual({ x0: 2, z0: 1, x1: 7, z1: 5 });
    expect(hm.takeDirty()).toBeNull();
  });

  it('raycasts down onto a slope', () => {
    const hm = new Heightmap(33, 1);
    for (let iz = 0; iz < 33; iz++)
      for (let ix = 0; ix < 33; ix++) hm.surface[hm.index(ix, iz)] = 0;
    const hit = hm.raycast({ x: 2, y: 10, z: 3 }, { x: 0, y: -1, z: 0 });
    expect(hit).not.toBeNull();
    expect(hit?.x).toBeCloseTo(2, 1);
    expect(hit?.z).toBeCloseTo(3, 1);
  });

  it('returns null when a ray misses the map', () => {
    const hm = new Heightmap(9, 1);
    expect(hm.raycast({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull();
  });
});
