import { describe, expect, it } from 'vitest';
import { CanalPath, type Pile } from '../src/core/canal';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { DigCrew } from '../src/core/digCrew';
import { GRID_N, type Pt } from '../src/core/heightmap';
import { generateMap, SAMPLE_SPACING } from '../src/core/mapgen';
import { Pound } from '../src/core/pound';
import { planRoute } from '../src/core/routePlanner';
import { PILE_EVERY } from '../src/core/spoil';
import type { WallSeg } from '../src/core/retaining';
import { RevisedList } from '../src/core/revised';

/** A crew set to dig a planned line from the stub, on seed 7, without a game. */
const crewOnSeed7 = (ahead = 14) => {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const map = generateMap(7, GRID_N, {
    treeDensity: 0,
    flowerDensity: 0,
    path: { ...cfg.path, enabled: false },
  });
  const path = new CanalPath();
  for (const s of map.stub) path.push(s);
  const pound = new Pound(map.hm, path, map.H, cfg, []);
  const site = { hm: map.hm, path, pound, piles: new RevisedList<Pile>(), map };
  const end = path.end as Pt;
  const h = map.lock.dir;
  const plan = planRoute(
    { samples: path.samples, map, cfg },
    { x: end.x + h.x * ahead, z: end.z + h.z * ahead },
  );
  const dug: Pt[] = [];
  const piles: Pile[] = [];
  const crew = new DigCrew(plan.points, site, cfg, {
    onDig: (p) => dug.push(p),
    onPile: (p) => piles.push(p),
  });
  return { crew, site, cfg, plan, dug, piles };
};

describe('dig crew, on its own', () => {
  it('digs at the dig speed, a sample at a time, carrying the remainder between frames', () => {
    const { crew, site, cfg } = crewOnSeed7();
    const start = site.path.length;
    const frame = (SAMPLE_SPACING / cfg.canal.digSpeed) * 0.6;
    expect(crew.work(frame)).toBe(false);
    expect(site.path.length).toBe(start);
    expect(crew.work(frame)).toBe(false);
    expect(site.path.length).toBe(start + 1);
    expect(crew.next).toBe(1);
  });

  it('digs the whole line, reports each sample, and throws up spoil every few units', () => {
    const { crew, site, plan, dug, piles } = crewOnSeed7();
    let done = false;
    for (let i = 0; i < 10000 && !done; i++) done = crew.work(0.05);
    expect(done).toBe(true);
    expect(crew.samples).toEqual(plan.points);
    expect(dug).toEqual(plan.points);
    expect(site.path.samples.slice(-plan.points.length)).toEqual(plan.points);
    const expected = Math.floor((plan.points.length * SAMPLE_SPACING) / PILE_EVERY);
    expect(piles.length).toBeGreaterThan(0);
    expect(piles.length).toBeLessThanOrEqual(expected);
    expect(site.piles.items).toEqual(piles);
    expect(crew.piles).toEqual(piles);
  });

  it('stops at a point it cannot dig', () => {
    const { crew, site } = crewOnSeed7();
    const stuck = crew.points[2] as Pt;
    site.path.push({ x: stuck.x, z: stuck.z });
    let done = false;
    for (let i = 0; i < 1000 && !done; i++) done = crew.work(0.05);
    expect(done).toBe(true);
    expect(crew.next).toBe(0);
    expect(crew.samples).toEqual([]);
  });

  it('records its work as changes that undo the cut, the samples and the spoil, and redo them', () => {
    const { crew, site } = crewOnSeed7();
    const ground = Float32Array.from(site.hm.surface);
    const samples = site.path.length;
    while (!crew.work(0.1));
    const dugGround = Float32Array.from(site.hm.surface);
    const target = {
      ...site,
      walls: new RevisedList<WallSeg>(),
      nature: undefined as never,
      footpath: undefined as never,
    };
    const changes = crew.changes();
    for (let i = changes.length - 1; i >= 0; i--) changes[i]?.revert(target);
    expect(site.hm.surface).toEqual(ground);
    expect(site.path.length).toBe(samples);
    expect(site.piles.items).toEqual([]);
    for (const c of changes) c.apply(target);
    expect(site.hm.surface).toEqual(dugGround);
    expect(site.piles.items).toEqual(crew.piles);
  });
});
