import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { laneEnds, rampGrade } from '../src/core/pathRamps';
import { finishDig, makeGame } from './helpers';

describe('the ramp up to a bridge', () => {
  it('bridges AC-2: the earth falls away from the masonry at the ramp’s slope, with no shelf', () => {
    const { game, cfg, map } = makeGame(7, (c) => {
      c.path.enabled = true;
    });
    for (let i = 5; i < map.route.length; i += 7) {
      if (!game.beginSurvey(game.site.path.end as Pt)) break;
      game.updateSurvey(map.route[i] as Pt);
      if (game.approveSurvey()) finishDig(game);
      else game.cancelSurvey();
    }
    game.update(5);
    const { hm, footpath } = game.site;
    expect(footpath.bridges.length).toBeGreaterThan(0);
    for (const b of footpath.bridges) {
      const lane = laneEnds(b, cfg);
      const steep = b.steep ?? { left: 1, right: 1 };
      for (const [side, k] of [
        ['left', 1],
        ['right', -1],
      ] as const) {
        const grade = rampGrade(steep[side], cfg.bridge);
        const top = b.level + lane[side];
        const at = (x: number): number =>
          hm.surfaceAt(
            b.at.x - b.dir.z * (b.halfSpan + x) * k,
            b.at.z + b.dir.x * (b.halfSpan + x) * k,
          );
        // Right at the masonry the grid keeps the earth off the towpath; the road covers that.
        for (const x of [0.4, 0.8, 1.2]) {
          expect(at(x), `${side} end, ${x} out`).toBeLessThan(top - x * grade + 0.08);
          expect(at(x), `${side} end, ${x} out`).toBeGreaterThan(top - x * grade - 0.2);
        }
      }
    }
  });
});
