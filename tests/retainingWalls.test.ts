import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { distToRect } from '../src/core/geometry';
import type { House } from '../src/core/mapgen';
import { getMaterials } from '../src/view/materials';
import { RetainingWalls } from '../src/view/retainingWalls';
import { finishDig, frame, makeGame, raiseWalls, surveyTo, walledGame, wallPosts } from './helpers';

const positions = (m: THREE.Mesh): THREE.BufferAttribute =>
  m.geometry.getAttribute('position') as THREE.BufferAttribute;

const maxY = (m: THREE.Mesh): number => {
  const p = positions(m);
  let max = -Infinity;
  for (let i = 0; i < p.count; i++) max = Math.max(max, p.getY(i));
  return max;
};

describe('RetainingWalls view', () => {
  it('draws nothing when there are no walls', () => {
    const { game, cfg } = makeGame(7);
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    expect(positions(w.mesh).count).toBe(0);
  });

  it('builds every wall in the bank stone, between the house and the slope', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    expect(w.mesh.material).toBe(getMaterials().bank);
    const runs = game.site.walls.runs;
    expect(w.mesh.userData.segments).toBe(runs.reduce((n, r) => n + r.length - 1, 0));
    for (const a of ['position', 'normal', 'uv', 'color'])
      for (const v of (w.mesh.geometry.getAttribute(a) as THREE.BufferAttribute).array)
        expect(Number.isFinite(v)).toBe(true);
    const house = game.site.map.village.houses.at(-1) as House;
    const pos = positions(w.mesh);
    expect(pos.count).toBeGreaterThan(0);
    for (let i = 0; i < pos.count; i++) {
      const d = distToRect({ x: pos.getX(i), z: pos.getZ(i) }, house);
      expect(d).toBeGreaterThan(0.3);
      expect(d).toBeLessThan(1.2);
    }
  });

  it('rises from its foot to the coping, a part at a time, as the masons reach it', () => {
    const { game, cfg } = makeGame(7);
    raiseWalls(game);
    surveyTo(game, 20);
    game.approveSurvey();
    const w = new RetainingWalls(game);
    while (game.phase === 'digging') {
      w.update(frame({ cfg }));
      expect(w.mesh.userData.segments).toBe(0);
      game.update(0.05);
    }
    const heights: number[] = [];
    const counts: number[] = [];
    while (game.phase === 'building') {
      game.update(0.1);
      w.update(frame({ cfg }));
      heights.push(maxY(w.mesh));
      counts.push(w.mesh.userData.segments as number);
    }
    expect(counts[0] as number).toBeLessThan(counts.at(-1) as number);
    for (let i = 1; i < counts.length; i++)
      expect(counts[i] as number).toBeGreaterThanOrEqual(counts[i - 1] as number);
    const top = Math.max(...wallPosts(game).map((p) => p.top));
    expect(heights.at(-1)).toBeCloseTo(top, 2);
    expect(heights.find(Number.isFinite) as number).toBeLessThan(top - 0.2);
  });

  it('goes when the line is undone, and is back at full height when it is redone', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    const full = maxY(w.mesh);
    game.undo();
    w.update(frame({ cfg }));
    expect(positions(w.mesh).count).toBe(0);
    game.redo();
    w.update(frame({ cfg }));
    expect(maxY(w.mesh)).toBeCloseTo(full, 3);
  });

  it('only rebuilds its geometry when something changed', () => {
    const { game, cfg } = walledGame();
    const w = new RetainingWalls(game);
    w.update(frame({ cfg }));
    const geo = w.mesh.geometry;
    finishDig(game);
    w.update(frame({ cfg }));
    expect(w.mesh.geometry).toBe(geo);
  });
});
