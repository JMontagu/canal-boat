import { describe, expect, it } from 'vitest';
import { lineFootprint } from '../src/core/footprint';
import { Game } from '../src/core/game';
import { dist } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { cutHalfOf } from '../src/core/pathBridges';
import { newStretches, previewPathWorks } from '../src/core/pathPreview';
import { copyMap, finishDig, makeGame } from './helpers';

const woody = (seed = 7) =>
  makeGame(seed, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  });

const sorted = (s: ReadonlySet<number>): number[] => [...s].sort((a, b) => a - b);

/** Aim a survey along the route until the line runs through trees; its points. */
const aimThroughTrees = (game: Game, route: readonly Pt[]): Pt[] => {
  game.beginSurvey(game.site.path.end as Pt);
  for (const t of route) {
    const plan = game.updateSurvey(t);
    if (plan?.status === 'ok' && game.surveyClearing.marked.trees.size > 0) return plan.points;
  }
  throw new Error('no line along the route runs through trees');
};

describe('what the survey would fell (nature AC-9)', () => {
  it('marks exactly the trees and flowers in the way of the line, and nothing while idle', () => {
    const { game, map } = woody();
    expect(game.surveyClearing.marked.trees.size).toBe(0);
    const points = aimThroughTrees(game, map.route);
    const felled = game.surveyClearing;
    const way = game.site.nature.inTheWay(
      lineFootprint(points, null, [], game.site.route.cfg, game.site.pound.reachOf(points)),
    );
    expect(sorted(felled.marked.trees)).toEqual(way.trees.map((t) => t.index));
    expect(sorted(felled.marked.flowers)).toEqual(way.flowers.map((f) => f.index));
    // A dry run: nothing has started to fall.
    expect(game.site.nature.standingTrees).toBe(game.site.map.trees.length);
  });

  it('lets trees go as the line moves away, and clears the marks on cancel', () => {
    const { game, map } = woody();
    aimThroughTrees(game, map.route);
    const marked = game.surveyClearing.marked.trees.size;
    const before = game.surveyClearing.revision;
    // A short line from the end reaches none of them.
    game.updateSurvey(map.route[2] as Pt);
    expect(game.surveyClearing.marked.trees.size).toBeLessThan(marked);
    expect(game.surveyClearing.revision).toBeGreaterThan(before);
    game.cancelSurvey();
    expect(game.surveyClearing.marked.trees.size).toBe(0);
  });

  it('marks the same trees the line then clears', () => {
    const { game, map } = woody();
    aimThroughTrees(game, map.route);
    const marked = sorted(game.surveyClearing.marked.trees);
    expect(game.approveSurvey()).toBe(true);
    const cleared = [...game.site.nature.treeState.keys()].filter(
      (i) => game.site.nature.treeState[i] !== 0,
    );
    expect(cleared).toEqual(marked);
  });
});

describe('flowers the survey would clear (nature AC-11)', () => {
  it('marks the flowers in the way, and they are the ones that then wilt', () => {
    for (const seed of [1, 2, 3, 7]) {
      const { game, map } = woody(seed);
      game.beginSurvey(game.site.path.end as Pt);
      const hit = map.route.some(
        (t) => game.updateSurvey(t)?.status === 'ok' && game.surveyClearing.marked.flowers.size > 0,
      );
      if (!hit) continue;
      const marked = sorted(game.surveyClearing.marked.flowers);
      expect(game.approveSurvey()).toBe(true);
      expect(game.surveyClearing.marked.flowers.size).toBe(0);
      const wilting = [...game.site.nature.flowerState.keys()].filter(
        (i) => game.site.nature.flowerState[i] !== 0,
      );
      expect(wilting).toEqual(marked);
      return;
    }
    throw new Error('no survey line along the route crosses flowers');
  });
});

describe('trees in the way of the path works (nature AC-10)', () => {
  /**
   * Seed 7 with the path, and a line aimed along the route that needs a bridge. Then the same map
   * with three trees planted: on the bridge's abutment, on the re-routed path, and far off.
   */
  function plantedGame(): { game: Game; target: Pt; onBridge: number; onPath: number } {
    const { game, map, cfg } = makeGame(7, (c) => (c.path.enabled = true));
    game.beginSurvey(game.site.path.end as Pt);
    for (const target of map.route) {
      const plan = game.updateSurvey(target);
      if (plan?.status !== 'ok') continue;
      const works = previewPathWorks(game.site, cfg, plan.points);
      const b = works?.bridges[0];
      if (!works || !b) continue;
      const cut = cutHalfOf(cfg.canal);
      const offCut = (p: Pt): boolean => plan.points.every((q) => dist(p, q) > cut + 1.5);
      // On the abutment, beyond the canal's cut.
      const side = b.halfSpan - 0.4;
      const abutment = { x: b.at.x - b.dir.z * side, z: b.at.z + b.dir.x * side };
      const stretch = newStretches(game.site.footpath.points, works.points)
        .flat()
        .find((p) => offCut(p) && works.bridges.every((x) => dist(p, x.at) > x.halfSpan + 2));
      if (!stretch || !offCut(abutment)) continue;
      const planted = copyMap(map);
      const n = planted.trees.length;
      planted.trees.push(
        { ...abutment, seed: 101 },
        { ...stretch, seed: 102 },
        { x: abutment.x + 30, z: abutment.z + 30, seed: 103 },
      );
      const g = new Game(planted, cfg);
      g.beginSurvey(g.site.path.end as Pt);
      g.updateSurvey(target);
      return { game: g, target, onBridge: n, onPath: n + 1 };
    }
    throw new Error('no line on seed 7 needs a bridge with a re-route clear of its cut');
  }

  it('marks trees under a bridge and on a re-routed stretch, and fells them with the rest', () => {
    const { game, onBridge, onPath } = plantedGame();
    expect(sorted(game.surveyClearing.marked.trees)).toEqual([onBridge, onPath]);
    expect(game.approveSurvey()).toBe(true);
    expect(game.phase).toBe('clearing');
    const state = game.site.nature.treeState;
    expect([state[onBridge], state[onPath], state[onPath + 1]]).toEqual([1, 1, 0]);
    finishDig(game);
    expect([state[onBridge], state[onPath], state[onPath + 1]]).toEqual([2, 2, 0]);
    // The path was re-routed where the survey showed, through the felled tree.
    expect(game.site.footpath.bridges.length).toBeGreaterThan(0);

    expect(game.undo()).toBe(true);
    expect([state[onBridge], state[onPath]]).toEqual([0, 0]);
    expect(game.redo()).toBe(true);
    expect([state[onBridge], state[onPath]]).toEqual([2, 2]);
  });
});
