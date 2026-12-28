import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { canalReach, edgeOf } from '../src/core/earthworks';
import { band } from '../src/core/footprint';
import { Game } from '../src/core/game';
import { distToPolyline } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { smoothstep } from '../src/core/noise';
import { World } from '../src/view/world';
import { INK } from '../src/view/surveyGuide';
import {
  copyMap,
  finishDig,
  landAhead,
  makeGame,
  raiseWalls,
  straightLine,
  surveyTo,
  swell,
} from './helpers';

/** A survey line aimed 28 units ahead over land `height` from the water in the middle. */
function aimed(height: number, house = false): ReturnType<typeof makeGame> {
  const g = makeGame(7);
  if (house) raiseWalls(g.game, height);
  // Land that climbs past the cutting limit does so as a hill in the game: no steeper than 1 in 2.
  else landAhead(g.game, height > 2 ? (u) => height * smoothstep(2, 16, u) : swell(height));
  surveyTo(g.game, 28);
  return g;
}

describe('hachures in the survey', () => {
  for (const [name, height, kind, slack, wider] of [
    ['an embankment', -1.2, 'embankment', 0.35, 0.2],
    ['a cutting', 1.2, 'cutting', 0.35, 0.2],
    // The hill allowance of AC-9: the lower canal beside each point cuts into its banks.
    ['land too high to cut', 4, 'cutting', 0.8, 1.2],
  ] as const) {
    it(`pounds AC-9: run down both sides of ${name}, and are what is then built`, () => {
      const { game, map } = aimed(height);
      const points = game.survey?.points ?? [];
      const slopes = game.surveySlopes;
      expect(slopes.every((q) => q.kind === kind)).toBe(true);
      // A pair at every point of the line well off the water's level.
      const { hm } = game.site;
      const off = points.filter((p) => Math.abs(hm.groundAt(p.x, p.z) - map.H) > 0.3);
      expect(off.length).toBeGreaterThan(20);
      expect(slopes.length).toBeGreaterThanOrEqual(2 * off.length);
      expect(game.approveSurvey()).toBe(true);
      finishDig(game);
      for (const q of slopes) {
        expect(Math.abs(hm.surfaceAt(q.top.x, q.top.z) - q.topY)).toBeLessThan(slack);
        expect(Math.abs(hm.surfaceAt(q.foot.x, q.foot.z) - q.footY)).toBeLessThan(slack);
      }
      // And nothing is heaped or cut beyond them.
      const { samples } = game.site.path;
      const reach = Math.max(
        ...slopes.map((q) => distToPolyline(kind === 'cutting' ? q.top : q.foot, samples)),
      );
      for (let idx = 0; idx < hm.surface.length; idx++) {
        const p = { x: hm.worldOf(idx % hm.n), z: hm.worldOf(Math.floor(idx / hm.n)) };
        const ahead =
          (p.x - (points[0] as Pt).x) * map.lock.dir.x +
          (p.z - (points[0] as Pt).z) * map.lock.dir.z;
        if (ahead < 0 || distToPolyline(p, samples) < reach + wider) continue;
        expect(hm.surface[idx]).toBe(hm.original[idx]);
      }
    });
  }

  for (const seeds of [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
  ]) {
    it(`pounds AC-9: straight digs over the hill stay within the allowance, seeds ${seeds.join(', ')}`, () => {
      for (const seed of seeds) {
        const { game, map } = makeGame(seed);
        const line = straightLine(game);
        game.beginSurvey(game.site.path.end as Pt);
        let k = line.length - 1;
        while (game.updateSurvey(line[k] as Pt)?.status !== 'ok' && k > 0) k--;
        const points = game.survey?.points ?? [];
        const { hm, pound } = game.site;
        // Over the hill, not stopped short of it.
        expect(Math.max(...points.map((p) => hm.groundAt(p.x, p.z) - map.H))).toBeGreaterThan(2.5);
        const drawn = band(points, pound.reachOf(points));
        const slopes = game.surveySlopes;
        expect(game.approveSurvey()).toBe(true);
        finishDig(game);
        for (const q of slopes)
          expect(Math.abs(hm.surfaceAt(q.foot.x, q.foot.z) - q.footY), `seed ${seed}`).toBeLessThan(
            0.8,
          );
        const built = [map.feeder, map.outflow, map.chamber, map.stub];
        for (let idx = 0; idx < hm.surface.length; idx++) {
          if (Math.abs((hm.surface[idx] as number) - (hm.original[idx] as number)) < 0.1) continue;
          const p = { x: hm.worldOf(idx % hm.n), z: hm.worldOf(Math.floor(idx / hm.n)) };
          if (built.some((c) => distToPolyline(p, c) < 8)) continue;
          expect(drawn.gap(p, 20), `seed ${seed}`).toBeLessThan(1.2);
        }
      }
    });
  }

  it('pounds AC-9: none on level land, nor when no line is aimed', () => {
    const { game } = aimed(0);
    expect(game.surveySlopes).toEqual([]);
    const hill = aimed(1.2).game;
    expect(hill.surveySlopes.length).toBeGreaterThan(0);
    hill.cancelSurvey();
    expect(hill.surveySlopes).toEqual([]);
  });

  it('pounds AC-9: stop where a holding wall will stand', () => {
    const open = aimed(1.4).game.surveySlopes;
    const { game } = aimed(1.4, true);
    const h = game.site.map.village.houses.at(-1) as { x: number; z: number };
    const reach = (slopes: typeof open): number =>
      Math.min(...slopes.map((q) => Math.hypot(q.top.x - h.x, q.top.z - h.z)));
    expect(reach(game.surveySlopes)).toBeGreaterThan(2.7);
    expect(reach(open)).toBeLessThan(2.7);
  });

  it('pounds AC-9: are drawn in the line’s own ink, and only while surveying', () => {
    const { game, cfg } = aimed(-1.2);
    const world = new World(new THREE.Scene(), game, cfg);
    const count = (): number => world.hachures.mesh.geometry.getAttribute('position')?.count ?? 0;
    const ink = (): string =>
      (world.hachures.mesh.material as THREE.MeshBasicMaterial).color.getHexString();
    world.update(0.1, 0.1, 1);
    expect(count()).toBeGreaterThan(0);
    expect(ink()).toBe(INK.valid.getHexString());
    game.cancelSurvey();
    world.update(0.1, 0.2, 1);
    expect(count()).toBe(0);
  });
});

describe('clearing out to the slopes', () => {
  for (const height of [-1.3, 1.3, 4]) {
    it(`pounds AC-10: marks and clears exactly what stands in the works, over land at ${height}`, () => {
      const probe = aimed(height);
      const points = probe.game.survey?.points ?? [];
      const h = probe.map.lock.dir;
      const { treeClear, flowerClear } = probe.cfg.nature;
      // Rows of trees and flowers across the line, at the middle of the swell.
      const planted = copyMap(probe.game.site.map);
      const mid = points[26] as Pt;
      const spots = Array.from({ length: 49 }, (_, k) => (k - 24) * 0.5);
      const at = (d: number, along: number): Pt => ({
        x: mid.x - h.z * d + h.x * along,
        z: mid.z + h.x * d + h.z * along,
      });
      planted.trees = spots.map((d) => ({ ...at(d, 0), seed: 1 }));
      const flower = { kind: 'daisy', seed: 1 } as unknown as (typeof planted.flowers)[number];
      planted.flowers = spots.map((d) => ({ ...flower, ...at(d, 1) }));
      const game = new Game(planted, probe.cfg);
      surveyTo(game, 28);
      const { samples } = game.site.path;
      const all = [...samples, ...points];
      const { canal, towpath } = probe.cfg;
      const reach = canalReach(game.site.hm, all, { level: planted.H, canal, towpath });
      const expected = (along: number, margin: number): number[] => {
        const r = reach[samples.length + 26 + along * 2] as { left: number; right: number };
        expect(Math.min(r.left, r.right)).toBeGreaterThan(edgeOf(probe.cfg.canal) + 1);
        return spots.flatMap((d, i) => {
          const gap = Math.abs(d) - (d >= 0 ? r.left : r.right);
          // Right on the margin either answer will do.
          if (Math.abs(gap - margin) < 0.05) return [];
          return gap < margin ? [i] : [];
        });
      };
      const { marked } = game.surveyClearing;
      const trees = expected(0, treeClear);
      const flowers = expected(1, flowerClear);
      expect([...marked.trees].filter((i) => !trees.includes(i)).length).toBeLessThanOrEqual(1);
      expect([...marked.trees]).toEqual(expect.arrayContaining(trees));
      expect([...marked.flowers].filter((i) => !flowers.includes(i)).length).toBeLessThanOrEqual(1);
      expect([...marked.flowers]).toEqual(expect.arrayContaining(flowers));

      const wanted = { trees: [...marked.trees], flowers: [...marked.flowers] };
      expect(game.approveSurvey()).toBe(true);
      while (game.phase === 'clearing') {
        expect(game.site.path.length).toBe(samples.length);
        game.update(0.1);
      }
      expect(wanted.trees.every((i) => game.site.nature.treeState[i] === 2)).toBe(true);
      finishDig(game);
      const gone = (s: ArrayLike<number>): number[] =>
        Array.from(s).flatMap((v, i) => (v === 0 ? [] : [i]));
      expect(gone(game.site.nature.treeState)).toEqual(wanted.trees.sort((a, b) => a - b));
      expect(gone(game.site.nature.flowerState)).toEqual(wanted.flowers.sort((a, b) => a - b));
    });
  }

  it('pounds AC-10: no tree is left standing on ground the works moved, on lines of 6 seeds', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { game, map } = makeGame(seed, (c) => (c.nature.treeDensity = 1));
      for (const k of [20, 45, 70, 95]) {
        if (!game.beginSurvey(game.site.path.end as Pt)) break;
        game.updateSurvey(map.route[k] as Pt);
        const marked = [...game.surveyClearing.marked.trees].sort((a, b) => a - b);
        const stood = Array.from(game.site.nature.treeState);
        if (!game.approveSurvey()) {
          game.cancelSurvey();
          continue;
        }
        finishDig(game);
        const fell = stood.flatMap((v, i) =>
          v === 0 && game.site.nature.treeState[i] !== 0 ? [i] : [],
        );
        expect(fell).toEqual(marked);
      }
      const { hm, nature } = game.site;
      map.trees.forEach((t, i) => {
        if (nature.treeState[i] !== 0) return;
        expect(
          Math.abs(hm.surfaceAt(t.x, t.z) - hm.groundAt(t.x, t.z)),
          `seed ${seed} tree ${i}`,
        ).toBeLessThan(0.06);
      });
    }
  });
});
