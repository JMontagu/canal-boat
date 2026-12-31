import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { GrassField } from '../src/view/grass';
import { finishDig, frame, makeGame } from './helpers';

describe('GrassField', () => {
  it('nature-and-clearing AC-15: loses the tufts the crew digs through, and undo brings them back', () => {
    const { game, cfg, map } = makeGame(7);
    const field = new GrassField(game.site, cfg);
    const at = (): number => {
      field.update(frame({ cfg, gameTime: game.time }));
      return field.growing;
    };
    const start = at();
    expect(start).toBeGreaterThan(1000);
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(map.route[40] as Pt);
    expect(at()).toBe(start); // aiming changes nothing
    game.approveSurvey();
    finishDig(game);
    const dug = at();
    expect(dug).toBeLessThan(start);
    const gone = field.state.filter((s) => !s.growing).map((s) => s.tuft);
    expect(game.undo()).toBe(true);
    expect(at()).toBe(start);
    expect(field.state.filter((s) => !s.growing).length).toBeLessThan(gone.length);
    expect(game.redo()).toBe(true);
    game.update(5);
    expect(at()).toBe(dug);
  });

  it('re-grows the whole field when a grass setting changes live, the same for the same seed', () => {
    const { game, cfg } = makeGame(7);
    const field = new GrassField(game.site, cfg);
    const first = field.count;
    cfg.nature.grassDensity *= 2;
    field.update(frame({ cfg }));
    expect(field.count).toBeGreaterThan(first * 1.7);
    cfg.nature.grassDensity /= 2;
    field.update(frame({ cfg }));
    expect(field.count).toBe(first);
    cfg.nature.grassDensity = 0;
    field.update(frame({ cfg }));
    expect(field.count).toBe(0);
    field.dispose();
  });

  it('look-and-feel AC-26: marks the same tufts frame by frame as when it looks at them all', () => {
    const { game, cfg, map } = makeGame(7, (c) => void (c.path.enabled = true));
    const field = new GrassField(game.site, cfg);
    const same = (): void => {
      const all = new GrassField(game.site, cfg);
      for (const f of [field, all]) f.update(frame({ cfg, gameTime: game.time }));
      expect(field.state.map((s) => s.growing)).toEqual(all.state.map((s) => s.growing));
      all.dispose();
    };
    same();
    const start = field.growing;
    game.beginSurvey(game.site.path.end as Pt);
    game.updateSurvey(map.route[40] as Pt);
    game.approveSurvey();
    for (let i = 0; i < 400 && game.phase !== 'idle'; i++) {
      game.update(0.1);
      field.update(frame({ cfg, gameTime: game.time }));
      if (i % 25 === 0) same();
    }
    same();
    expect(field.growing).toBeLessThan(start);
    game.undo();
    same();
  });
});
