import { describe, expect, it } from 'vitest';
import { bareGround } from '../src/core/bareGround';
import { distToPolyline } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { finishDig, makeGame, surveyTo } from './helpers';

describe('towpath AC-18: digging leaves no spoil piles', () => {
  it('leaves the ground and its grass past the works exactly as before', () => {
    const { game, cfg } = makeGame(7);
    const { hm } = game.site;
    const ground = Float32Array.from(hm.surface);
    const bare = bareGround(game.site, cfg, game.time);
    surveyTo(game, 26);
    expect(game.approveSurvey()).toBe(true);
    finishDig(game);
    const after = bareGround(game.site, cfg, game.time);
    // Past the reach of any cut or bank on this land. The heaps used to lie beyond it.
    const past = 5.5;
    const line: Pt[] = game.site.path.samples;
    let checked = 0;
    for (let i = 0; i < hm.n * hm.n; i++) {
      const p = { x: hm.worldOf(i % hm.n), z: hm.worldOf(Math.floor(i / hm.n)) };
      if (distToPolyline(p, line) < past) continue;
      checked++;
      expect(hm.surface[i]).toBe(ground[i]);
      expect(after[i]).toBe(bare[i]);
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
