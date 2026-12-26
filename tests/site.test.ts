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
    expect(site.walls.runs).toEqual([]);
  });

  it('has the masons plan path bridges only when there is a village path', () => {
    expect(new Site(mapWith(false), cfg).planners).toHaveLength(1);
    const withPath = new Site(mapWith(true), cfg);
    expect(withPath.planners).toHaveLength(2);
    expect(withPath.footpath.points.length).toBeGreaterThan(0);
  });
});
