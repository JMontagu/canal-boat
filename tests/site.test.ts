import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, cloneConfig } from '../src/core/config';
import { GRID_N } from '../src/core/heightmap';
import { Site } from '../src/core/site';
import { copyMap, sharedMap } from './helpers';

const cfg = cloneConfig(DEFAULT_CONFIG);
const mapWith = (path: boolean) =>
  copyMap(
    sharedMap(7, GRID_N, {
      treeDensity: 0,
      flowerDensity: 0,
      path: { ...cfg.path, enabled: path },
    }),
  );

describe('site, without a game', () => {
  it('starts with the stub dug and the canal not yet at the dock', () => {
    const map = mapWith(false);
    const site = new Site(map, cfg);
    expect(site.path.length).toBe(map.stub.length);
    expect(site.dockPoint).toEqual(map.outflow[0]);
    expect(site.connectedToDock).toBe(false);
    expect(site.piles.items).toEqual([]);
    expect(site.walls.items).toEqual([]);
  });

  it('has the masons plan path bridges only when there is a village path', () => {
    expect(new Site(mapWith(false), cfg).planners).toHaveLength(1);
    const withPath = new Site(mapWith(true), cfg);
    expect(withPath.planners).toHaveLength(2);
    expect(withPath.footpath.points.length).toBeGreaterThan(0);
  });

  it('masks only the walls that have started to rise', () => {
    const site = new Site(mapWith(false), cfg);
    site.walls.push({ i: 3, side: 1, top: 1, bottom: 0, t0: 0 });
    site.walls.push({ i: 8, side: -1, top: 1, bottom: 0, t0: 5 });
    const mask = site.wallMask(1, true);
    expect(mask.get(3)).toBe(1);
    expect(mask.get(4)).toBe(1);
    expect(mask.has(8)).toBe(false);
  });
});
