import { describe, expect, it } from 'vitest';
import type { Game } from '../src/core/game';
import { dist } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { newStretches, PathPreview, previewPathWorks } from '../src/core/pathPreview';
import { finishDig, makeGame } from './helpers';

const withPath = (seed = 7) => makeGame(seed, (c) => (c.path.enabled = true));

/**
 * Start a survey on seed 7 and aim it at the first point along the guaranteed route whose line
 * can be dug and crosses the village path. Returns that target.
 */
function aimAcrossPath(game: Game, route: readonly Pt[]): Pt {
  game.beginSurvey(game.site.path.end as Pt);
  for (const t of route) {
    const plan = game.updateSurvey(t);
    if (plan?.status !== 'ok') continue;
    if (previewPathWorks(game.site, game.site.route.cfg, plan.points)?.bridges.length) return t;
  }
  throw new Error('no survey line along the route crosses the path');
}

describe('newStretches', () => {
  const P = (x: number): Pt => ({ x, z: 0 });
  it('finds each run of new points, joined to the old path either side', () => {
    const before = [P(0), P(1), P(2), P(3), P(4), P(5), P(6)];
    const after = [P(0), P(1), { x: 1.5, z: 1 }, P(3), { x: 3.5, z: 1 }, { x: 4.5, z: 1 }, P(6)];
    expect(newStretches(before, after)).toEqual([
      [P(1), { x: 1.5, z: 1 }, P(3)],
      [P(3), { x: 3.5, z: 1 }, { x: 4.5, z: 1 }, P(6)],
    ]);
  });

  it('finds nothing when the path is the same', () => {
    const pts = [P(0), P(1), P(2)];
    expect(
      newStretches(
        pts,
        pts.map((p) => ({ ...p })),
      ),
    ).toEqual([]);
  });
});

describe('the survey preview of the path works (village-path AC-13)', () => {
  it('shows the bridges the masons then build, and changes nothing until then', () => {
    const { game, map } = withPath();
    aimAcrossPath(game, map.route);
    const fp = game.site.footpath;
    const points = fp.points.map((p) => ({ ...p }));
    const revision = fp.revision;
    const sketch = game.surveyPathSketch!;
    expect(sketch.bridges.length).toBeGreaterThan(0);
    // A dry run: the path is as it was.
    expect(fp.points).toEqual(points);
    expect(fp.revision).toBe(revision);
    expect(fp.bridges).toHaveLength(0);

    // Crossing the path never blocks a survey.
    expect(game.approveSurvey()).toBe(true);
    expect(game.surveyPathSketch).toBeNull();
    finishDig(game);
    expect(fp.bridges).toHaveLength(sketch.bridges.length);
    sketch.bridges.forEach((b, k) => {
      const built = fp.bridges[k]!;
      expect(dist(b.at, built.at)).toBeLessThan(1e-6);
      expect(b.i).toBe(built.i);
    });
    // Each previewed stretch is on the path as re-routed.
    for (const s of sketch.stretches) {
      for (const p of s) expect(fp.points.some((q) => dist(p, q) < 1e-6)).toBe(true);
    }
  });

  it('is null with no survey, after a cancel, and on a map without a path', () => {
    const { game, map } = withPath();
    expect(game.surveyPathSketch).toBeNull();
    aimAcrossPath(game, map.route);
    expect(game.surveyPathSketch).not.toBeNull();
    game.cancelSurvey();
    expect(game.surveyPathSketch).toBeNull();

    const off = makeGame(7);
    off.game.beginSurvey(off.game.site.path.end as Pt);
    off.game.updateSurvey(map.route[40] as Pt);
    expect(off.game.surveyPathSketch).toBeNull();
  });

  it('plans a new line at most once every survey.previewEvery seconds', () => {
    const { game, map, cfg } = withPath();
    aimAcrossPath(game, map.route);
    const preview = new PathPreview(game.site, cfg);
    const crossing = game.survey!.points;
    const first = preview.of(crossing, 20);
    expect(first?.bridges.length).toBeGreaterThan(0);
    // The same line is not planned again.
    expect(preview.of(crossing.slice(), 20 + cfg.survey.previewEvery)).toBe(first);
    // A new line, too soon after: the last plan stands, then the new one comes.
    const short = crossing.slice(0, 4);
    expect(preview.of(short, 20 + cfg.survey.previewEvery / 2)).toBe(first);
    expect(preview.of(short, 20 + cfg.survey.previewEvery)).toBeNull();
    // A new survey is planned at once.
    expect(preview.of(null, 21)).toBeNull();
    expect(preview.of(crossing, 21)?.bridges.length).toBeGreaterThan(0);
  });
});
