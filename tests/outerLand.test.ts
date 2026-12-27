import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { CLUMP_TREES, layerRadius, outerClumps, outerHills, ridgeAt } from '../src/core/outerLand';
import { OuterHills } from '../src/view/outerHills';
import { OuterWoods } from '../src/view/outerWoods';
import { frame } from './helpers';

const { look } = DEFAULT_CONFIG;
// The map is 256 grid points at 0.5 apart: 64 units out from its centre to each edge.
const MAP_HALF = 64;

describe('the land beyond the map: placement', () => {
  it('look-and-feel AC-30: woods stand from the set distance out, past the map, and not on it', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const clumps = outerClumps(seed, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
      expect(clumps).toHaveLength(look.outerWoods);
      for (const c of clumps) {
        expect(c.trees).toHaveLength(CLUMP_TREES);
        // The clump's centre is within a few units of its trees, so test every tree.
        for (const t of c.trees) {
          const r = Math.hypot(t.x, t.z);
          expect(r).toBeGreaterThan(MAP_HALF * Math.SQRT2);
          expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeGreaterThan(MAP_HALF);
          expect(r).toBeLessThan(look.outerRadius + 10);
        }
      }
    }
  });

  it('look-and-feel AC-30: every painted layer stands within the horizon', () => {
    for (let k = 0; k < look.outerLayers; k++) {
      const r = layerRadius(k, look.outerLayers, look.outerRadius, look.outerHorizon);
      expect(r).toBeGreaterThan(look.outerRadius);
      expect(r).toBeLessThanOrEqual(look.outerHorizon);
    }
    expect(layerRadius(look.outerLayers - 1, look.outerLayers, 250, 400)).toBe(400);
  });

  it('is the same for a seed every time, and differs between seeds', () => {
    const a = outerClumps(3, 10, 150, 250);
    expect(outerClumps(3, 10, 150, 250)).toEqual(a);
    expect(outerClumps(4, 10, 150, 250)).not.toEqual(a);
    expect(outerHills(3, 6)).toEqual(outerHills(3, 6));
  });

  it('places hills spread round the whole map, with a height on each', () => {
    const hills = outerHills(7, look.outerHills);
    expect(hills).toHaveLength(look.outerHills);
    const angles = hills.map((h) => h.angle).sort((a, b) => a - b);
    expect(angles[angles.length - 1]! - angles[0]!).toBeGreaterThan(Math.PI);
    for (const h of hills) expect(h.height).toBeGreaterThan(0);
  });

  it('raises the ridge over a hill and leaves the tree-line where there is none', () => {
    const hill = { angle: 1, halfWidth: 0.3, height: 50 };
    const up = ridgeAt(1, [hill], 1);
    expect(up).toBeGreaterThan(ridgeAt(1 + Math.PI, [hill], 1) + 40);
    expect(ridgeAt(1 + Math.PI, [hill], 1)).toBeCloseTo(ridgeAt(1 + Math.PI, [], 1), 6);
  });
});

describe('the land beyond the map: views', () => {
  it('draws the woods in one instanced mesh for each kind, without shadows', () => {
    const clumps = outerClumps(7, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
    const woods = new OuterWoods(clumps, look.outerTreeScale);
    const kinds = new Set(clumps.map((c) => c.kind));
    expect(woods.meshes).toHaveLength(kinds.size);
    expect(woods.meshes.length).toBeLessThanOrEqual(3);
    for (const m of woods.meshes) {
      expect(m.castShadow).toBe(false);
      expect(m.count).toBe(clumps.filter((c) => c.kind === m.userData.kind).length * CLUMP_TREES);
    }
    woods.dispose();
  });

  it('draws each painted layer as one card, three layers at most in the default look', () => {
    const hills = new OuterHills(7);
    hills.update(frame());
    expect(hills.group.children).toHaveLength(look.outerLayers);
    const before = hills.group.children[0];
    hills.update(frame());
    expect(hills.group.children[0]).toBe(before);
    for (const m of hills.group.children) {
      const mesh = m as THREE.Mesh;
      expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(100);
    }
    hills.dispose();
  });
});
