import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { wallOffset } from '../src/core/retaining';
import { getMaterials } from '../src/view/materials';
import { RetainingWalls } from '../src/view/retainingWalls';
import { finishDig, frame, makeGame, surveyTo, tilt, walledGame } from './helpers';

const maxY = (m: THREE.Mesh): number => {
  const p = m.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!p) return -Infinity;
  let max = -Infinity;
  for (let i = 0; i < p.count; i++) max = Math.max(max, p.getY(i));
  return max;
};

describe('RetainingWalls view', () => {
  it('draws nothing when there are no walls', () => {
    const { game, cfg } = makeGame(7);
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    expect(w.mesh.geometry.getAttribute('position')?.count ?? 0).toBe(0);
  });

  it('builds a stone wall for every planned segment, in the bank stone', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    expect(w.mesh.material).toBe(getMaterials().bank);
    expect(w.mesh.userData.segments).toBe(game.site.walls.length);
    const pos = w.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(pos.count).toBe(game.site.walls.length * 24);
    for (const a of ['position', 'normal', 'uv', 'color']) {
      for (const v of (w.mesh.geometry.getAttribute(a) as THREE.BufferAttribute).array) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it('rises from its foot to the coping, a stretch at a time, as the masons reach it', () => {
    const { game, cfg } = makeGame(7);
    tilt(game, 0.3, -46, 20);
    surveyTo(game, 40);
    game.approveSurvey();
    while (game.phase === 'digging') game.update(0.05);
    const w = new RetainingWalls(game);
    const heights: number[] = [];
    const counts: number[] = [];
    while (game.phase === 'building') {
      game.update(0.1);
      w.update(frame({ cfg }));
      heights.push(maxY(w.mesh));
      counts.push(w.mesh.userData.segments as number);
    }
    w.update(frame({ cfg }));
    heights.push(maxY(w.mesh));
    counts.push(w.mesh.userData.segments as number);
    expect(counts[0] as number).toBeLessThan(counts[counts.length - 1] as number);
    for (let i = 1; i < counts.length; i++)
      expect(counts[i] as number).toBeGreaterThanOrEqual(counts[i - 1] as number);
    const top = Math.max(...game.site.walls.items.map((s) => s.top));
    expect(heights[heights.length - 1]).toBeCloseTo(top, 2);
    // Early on, a wall that has only just started is much lower than its full height.
    const firstSeg = game.site.walls.items[0] as { bottom: number; top: number };
    const early = heights.find((h) => Number.isFinite(h)) as number;
    expect(early).toBeLessThan(firstSeg.top - 0.2);
  });

  it('puts the wall just outside the water on the downhill bank, with its foot below the low ground', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    const pos = w.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const w0 = wallOffset(cfg.canal);
    let inner = 0;
    for (let i = 0; i < pos.count; i += 97) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const d = Math.min(...game.site.path.samples.map((s) => Math.hypot(s.x - x, s.z - z)));
      expect(d).toBeGreaterThan(w0 - 0.12);
      expect(d).toBeLessThan(w0 + 1.2);
      if (Math.abs(d - w0) < 0.1) inner++;
      expect(pos.getY(i)).toBeGreaterThan(game.site.hm.surfaceAt(x, z) - 4);
    }
    expect(inner).toBeGreaterThan(0);
  });

  it('keeps the walls when the line is undone and redone: gone, then back at full height', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    const full = maxY(w.mesh);
    game.undo();
    w.update(frame({ cfg }));
    expect(w.mesh.geometry.getAttribute('position')?.count ?? 0).toBe(0);
    game.redo();
    w.update(frame({ cfg }));
    expect(maxY(w.mesh)).toBeCloseTo(full, 3);
  });

  it('only rebuilds its geometry when something changed', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    const geo = w.mesh.geometry;
    w.update(frame({ cfg }));
    expect(w.mesh.geometry).toBe(geo);
    finishDig(game);
    w.update(frame({ cfg }));
    expect(w.mesh.geometry).toBe(geo);
  });
});
