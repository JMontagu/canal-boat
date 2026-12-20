import { describe, expect, it } from 'vitest';
import { carveSample, CanalPath, History } from '../src/core/canal';
import { DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap } from '../src/core/heightmap';

// The carve-shape tests use fixed dimensions (3 wide, 1 deep, 1:1 banks), not the tuned defaults.
const cfg = { ...DEFAULT_CONFIG.canal, width: 3, depth: 1, bankRun: 1 };

function flat(level = 6): Heightmap {
  const hm = new Heightmap(129, 0.5);
  hm.original.fill(level);
  hm.surface.fill(level);
  return hm;
}

describe('carveSample', () => {
  it('digs the bed a fixed depth below the original ground', () => {
    const hm = flat();
    carveSample(hm, { x: 0, z: 0 }, cfg);
    expect(hm.surfaceAt(0, 0)).toBeCloseTo(5);
  });

  it('keeps the bed flat across half the width and slopes the banks up to the ground', () => {
    const hm = flat();
    carveSample(hm, { x: 0, z: 0 }, cfg);
    expect(hm.surfaceAt(1, 0)).toBeCloseTo(5);
    expect(hm.surfaceAt(2, 0)).toBeCloseTo(5.5, 1);
    expect(hm.surfaceAt(2.6, 0)).toBeCloseTo(6, 5);
    expect(hm.surfaceAt(5, 0)).toBe(6);
  });

  it('never raises the ground and is idempotent', () => {
    const hm = flat();
    carveSample(hm, { x: 0, z: 0 }, cfg);
    const copy = new Float32Array(hm.surface);
    carveSample(hm, { x: 0, z: 0 }, cfg);
    expect(Array.from(hm.surface)).toEqual(Array.from(copy));
    for (let i = 0; i < hm.surface.length; i++) {
      expect(hm.surface[i] as number).toBeLessThanOrEqual(hm.original[i] as number);
    }
  });

  it('reports each change with the old value and marks the dirty area', () => {
    const hm = flat();
    const seen: Array<[number, number]> = [];
    carveSample(hm, { x: 0, z: 0 }, cfg, (i, before) => seen.push([i, before]));
    expect(seen.length).toBeGreaterThan(10);
    expect(seen.every(([, b]) => b === 6)).toBe(true);
    expect(hm.takeDirty()).not.toBeNull();
  });

  it('follows sloping ground at a constant depth', () => {
    const hm = new Heightmap(129, 0.5);
    for (let iz = 0; iz < 129; iz++) {
      for (let ix = 0; ix < 129; ix++) hm.original[hm.index(ix, iz)] = hm.worldOf(ix) * 0.2 + 6;
    }
    hm.surface.set(hm.original);
    carveSample(hm, { x: -10, z: 0 }, cfg);
    carveSample(hm, { x: 10, z: 0 }, cfg);
    expect(hm.surfaceAt(-10, 0)).toBeCloseTo(hm.groundAt(-10, 0) - 1, 1);
    expect(hm.surfaceAt(10, 0)).toBeCloseTo(hm.groundAt(10, 0) - 1, 1);
  });
});

describe('CanalPath', () => {
  it('pushes and pops samples from the end', () => {
    const p = new CanalPath();
    p.push({ x: 0, z: 0 });
    p.push({ x: 1, z: 0 });
    expect(p.end).toEqual({ x: 1, z: 0 });
    p.popMany(1);
    expect(p.length).toBe(1);
    p.popMany(5);
    expect(p.length).toBe(0);
    expect(p.end).toBeNull();
  });
});

describe('History', () => {
  const entry = {
    cells: new Int32Array(),
    before: new Float32Array(),
    after: new Float32Array(),
    samples: [],
    piles: [],
  };

  it('undoes and redoes in order', () => {
    const h = new History();
    h.push(entry);
    h.push({ ...entry });
    expect(h.size).toBe(2);
    expect(h.popUndo()).toBeDefined();
    expect(h.canRedo).toBe(true);
    expect(h.popRedo()).toBeDefined();
    expect(h.canRedo).toBe(false);
  });

  it('a new action clears redo', () => {
    const h = new History();
    h.push(entry);
    h.popUndo();
    h.push(entry);
    expect(h.canRedo).toBe(false);
  });

  it('has no step limit', () => {
    const h = new History();
    for (let i = 0; i < 5000; i++) h.push(entry);
    expect(h.size).toBe(5000);
  });
});
