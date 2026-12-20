import { describe, expect, it } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { RevisedList } from '../src/core/revised';
import { makeGame } from './helpers';

describe('RevisedList', () => {
  it('counts each change, and nothing for a change that changes nothing', () => {
    const l = new RevisedList<number>();
    expect(l.revision).toBe(0);
    l.push(1, 2, 3);
    expect(l.revision).toBe(1);
    expect([...l]).toEqual([1, 2, 3]);
    l.push();
    l.dropLast(0);
    expect(l.revision).toBe(1);
    l.dropLast(2);
    expect(l.items).toEqual([1]);
    expect(l.length).toBe(1);
    expect(l.revision).toBe(2);
    l.dropLast(5);
    expect(l.items).toEqual([]);
    expect(l.revision).toBe(3);
  });
});

describe('Site revisions', () => {
  it('go up as a line is dug and built, and again when it is undone and redone', () => {
    const { game, map } = makeGame(7, (c) => {
      c.path.enabled = true;
      c.nature.treeDensity = 1;
      c.nature.flowerDensity = 1;
    });
    const site = game.site;
    const parts = (): number[] => [
      site.path.revision,
      site.piles.revision,
      site.walls.revision,
      site.nature.revision,
      site.footpath.revision,
    ];
    // Dig lines along the likely route until one has cleared nature and crossed the path. (Seed 7
    // is too flat for walls; those are added by hand below.)
    const start = parts();
    for (const t of map.route.filter((_, i) => i % 6 === 5)) {
      if (!game.beginSurvey(site.path.end as Pt)) continue;
      game.updateSurvey(t);
      if (!game.approveSurvey()) {
        game.cancelSurvey();
        continue;
      }
      for (let i = 0; i < 3000 && game.working; i++) game.update(0.1);
      if (parts().every((r, k) => k === 2 || r > (start[k] as number))) break;
    }
    site.walls.push({ i: 3, side: 1, top: 1, bottom: 0, t0: 0 });
    const built = parts();
    built.forEach((r, k) => expect(r).toBeGreaterThan(start[k] as number));
    expect(site.revision).toBe(built.reduce((a, b) => a + b));
    site.walls.dropLast(1);

    const before = site.revision;
    game.undo();
    const undone = site.revision;
    expect(undone).toBeGreaterThan(before);
    game.redo();
    expect(site.revision).toBeGreaterThan(undone);
  });

  it('stays the same while nothing changes', () => {
    const { game } = makeGame(7);
    const r = game.site.revision;
    for (let i = 0; i < 30; i++) game.update(0.1);
    expect(game.site.revision).toBe(r);
  });
});
