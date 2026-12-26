import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Slope } from '../src/core/earthworks';
import type { PathBridge } from '../src/core/footpath';
import { Heightmap } from '../src/core/heightmap';
import { Hachures } from '../src/view/hachures';
import { BRIDGE, createArchBridge, createHoldingWall } from '../src/view/masonry';
import { PathCutouts } from '../src/view/pathCutouts';
import { TerrainMesh } from '../src/view/terrainMesh';

const ink = new THREE.Color('#000000');
const boxOf = (o: THREE.Object3D): THREE.Box3 => new THREE.Box3().setFromObject(o);

describe('Hachures', () => {
  const slope: Slope = {
    kind: 'embankment',
    top: { x: 0, z: 4 },
    foot: { x: 0, z: 6 },
    topY: 1,
    footY: 0,
  };

  it('pounds AC-9: draws a stroke down each slope, lying on the land', () => {
    const h = new Hachures(new Heightmap(65, 0.5), ink);
    h.update([slope]);
    const box = boxOf(h.mesh);
    expect(box.min.z).toBeCloseTo(4, 1);
    expect(box.max.z).toBeGreaterThan(5.7);
    expect(box.max.z).toBeLessThan(6.1);
    expect(box.max.y).toBeLessThan(0.3);
    h.update([]);
    expect(h.mesh.geometry.getAttribute('position').count).toBe(0);
  });

  it('hangs a ramp’s strokes from the paper path on it', () => {
    const h = new Hachures(new Heightmap(65, 0.5), ink);
    h.update([{ ...slope, kind: 'ramp' }]);
    expect(boxOf(h.mesh).max.y).toBeGreaterThan(1);
  });
});

describe('stonework at earthworks', () => {
  it('pounds AC-15: ends a bridge at the land, its crown never below the land or the usual height', () => {
    const size = { halfSpan: 6, length: 3.2 };
    const crown = (left: number, right: number): number =>
      boxOf(createArchBridge({ x: 0, z: 0 }, { x: 0, z: 1 }, 0, { ...size, ends: { left, right } }))
        .max.y;
    expect(crown(1, 1.4)).toBeCloseTo(BRIDGE.deck);
    expect(crown(1, 3)).toBeCloseTo(3);
  });

  it('puts the end on the left of the canal’s way on the left', () => {
    // The canal runs along +z, so its left is -x.
    const mesh = createArchBridge({ x: 0, z: 0 }, { x: 0, z: 1 }, 0, {
      halfSpan: 6,
      length: 3.2,
      ends: { left: 1.5, right: 0 },
    });
    const pos = mesh.geometry.getAttribute('position');
    const topAt = (x: number): number => {
      let y = -Infinity;
      for (let i = 0; i < pos.count; i++)
        if (Math.abs(pos.getX(i) - x) < 1e-3) y = Math.max(y, pos.getY(i));
      return y;
    };
    expect(topAt(-6)).toBeCloseTo(1.5);
    expect(topAt(6)).toBeCloseTo(0);
  });

  it('builds a holding wall through its posts, stepping down with the slope', () => {
    const wall = createHoldingWall([
      { earth: { x: 0, z: 0 }, outer: { x: 0, z: 0.7 }, top: 1, foot: -0.3 },
      { earth: { x: 2, z: 0 }, outer: { x: 2, z: 0.7 }, top: 0.4, foot: -0.3 },
    ]);
    const box = boxOf(wall);
    expect(box.max.y).toBeCloseTo(1);
    expect(box.min.y).toBeCloseTo(-0.3);
    expect(box.max.x).toBeCloseTo(2);
  });

  it('turns a holding wall’s coping up to the light, whichever way its posts run', () => {
    const posts = [0, 1, 2].map((x) => ({
      earth: { x, z: 0 },
      outer: { x, z: 0.7 },
      top: 1,
      foot: -0.3,
    }));
    for (const run of [posts, [...posts].reverse()]) {
      const geo = createHoldingWall(run).geometry;
      const pos = geo.getAttribute('position');
      const normal = geo.getAttribute('normal');
      const up: number[] = [];
      for (let i = 0; i < pos.count; i += 3)
        if ([0, 1, 2].every((k) => Math.abs(pos.getY(i + k) - 1) < 1e-6)) up.push(normal.getY(i));
      expect(up.length).toBeGreaterThan(0);
      expect(Math.min(...up)).toBeGreaterThan(0.99);
    }
  });
});

describe('PathCutouts on ramps', () => {
  const bridge: PathBridge = {
    i: 0,
    at: { x: 0, z: 0 },
    dir: { x: 1, z: 0 },
    halfSpan: 5.4,
    width: 3.2,
    level: 1.2,
    t0: 0,
  };
  const stretch = Array.from({ length: 8 }, (_, i) => ({ x: 0, z: 6 + i }));
  const heights = (ramps?: Array<{ x: number; z: number; top: number; half: number }>) => {
    const c = new PathCutouts(new Heightmap(65, 0.5), { ink, paper: ink });
    c.update({ bridges: [bridge], stretches: [stretch], ramps }, 1.6);
    return boxOf(c.group);
  };

  it('pounds AC-17: stands the bridge and lays the path at the heights they will be built', () => {
    const ramps = stretch.map((p, i) => ({ ...p, top: 1.2 - i / 6, half: 1.2 }));
    expect(heights(ramps).min.y).toBeGreaterThan(0);
    expect(heights(ramps).max.y - heights().max.y).toBeCloseTo(1.2);
  });

  it('leaves the drawings on the land where there are no ramps', () => {
    expect(heights().min.y).toBeCloseTo(-0.05);
  });
});

describe('TerrainMesh on an embankment', () => {
  it('bares the bank where heaped earth meets the cut, and nothing on plain digging', () => {
    const hm = new Heightmap(17, 0.5);
    const terrain = new TerrainMesh(hm);
    const heaped = terrain.mesh.geometry.getAttribute('aHeaped');
    const set = (ix: number, d: number): void => {
      hm.surface[hm.index(ix, 8)] = d;
      hm.markIndexDirty(hm.index(ix, 8));
    };
    set(6, -0.5);
    terrain.sync();
    expect(heaped.getX(hm.index(6, 8))).toBe(0);
    set(7, 0.5);
    terrain.sync();
    expect(heaped.getX(hm.index(6, 8))).toBe(1);
    expect(heaped.getX(hm.index(7, 8))).toBe(1);
    expect(heaped.getX(hm.index(8, 8))).toBe(0);
    // A slight bank is marked only faintly, so its edge doesn't show the grid.
    set(7, 0.05);
    terrain.sync();
    expect(heaped.getX(hm.index(7, 8))).toBeCloseTo(0.1);
  });
});
