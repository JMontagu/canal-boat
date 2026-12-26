import { describe, expect, it } from 'vitest';
import { CanalPath, History } from '../src/core/canal';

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
  const entry = { changes: [] };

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
