import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FLOWER_COLORS } from '../src/core/nature';
import { FlowerField } from '../src/view/flowers';
import { frame, makeGame } from './helpers';

const meadow = (seed = 7) =>
  makeGame(seed, (c) => {
    c.nature.flowerDensity = 1;
  });

const matrixOf = (m: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const out = new THREE.Matrix4();
  m.getMatrixAt(i, out);
  return out;
};
const scaleOf = (m: THREE.InstancedMesh, i: number): number =>
  new THREE.Vector3().setFromMatrixScale(matrixOf(m, i)).x;
const gap = (a: THREE.Color, b: THREE.Color): number => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
const colorOf = (m: THREE.InstancedMesh, i: number): THREE.Color => {
  const c = new THREE.Color();
  m.getColorAt(i, c);
  return c;
};

describe('FlowerField', () => {
  it('draws every flower as a stem and a bloom, standing on the ground', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const n = game.site.map.flowers.length;
    expect(n).toBeGreaterThan(250);
    expect(f.stems.count).toBe(n);
    expect(f.blooms.count).toBe(n);
    expect(f.standing).toBe(n);
    for (const i of [0, 10, n - 1]) {
      const fl = game.site.map.flowers[i] as { x: number; z: number };
      const p = new THREE.Vector3().setFromMatrixPosition(matrixOf(f.stems, i));
      expect(p.x).toBeCloseTo(fl.x);
      expect(p.z).toBeCloseTo(fl.z);
      expect(p.y).toBeCloseTo(game.site.hm.groundAt(fl.x, fl.z));
      const b = new THREE.Vector3().setFromMatrixPosition(matrixOf(f.blooms, i));
      expect(b.y).toBeGreaterThan(p.y + 0.2);
    }
  });

  it('colours the blooms from the flower palette and the stems green', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const hues = new Set<string>();
    for (let i = 0; i < game.site.map.flowers.length; i += 7) {
      const c = colorOf(f.blooms, i);
      hues.add(c.getHexString().slice(0, 2));
      const stem = colorOf(f.stems, i);
      expect(stem.g).toBeGreaterThan(stem.r);
    }
    expect(hues.size).toBeGreaterThan(3);
    expect(FLOWER_COLORS.length).toBeGreaterThanOrEqual(5);
  });

  it('droops, browns and then shrinks away when it is cleared', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const i = 12;
    const total = game.site.nature.settings.wiltTime;
    const base = new THREE.Vector3().setFromMatrixPosition(matrixOf(f.blooms, i));
    const original = colorOf(f.blooms, i).clone();
    game.site.nature.flowerState[i] = 1;
    game.site.nature.flowerT0[i] = 0;
    f.update(frame({ gameTime: total * 0.25, nature: game.site.nature.settings }));
    const drooping = new THREE.Vector3().setFromMatrixPosition(matrixOf(f.blooms, i));
    expect(drooping.y).toBeLessThan(base.y - 0.02);
    expect(Math.hypot(drooping.x - base.x, drooping.z - base.z)).toBeGreaterThan(0.02);
    const early = colorOf(f.blooms, i).clone();
    f.update(frame({ gameTime: total * 0.6, nature: game.site.nature.settings }));
    const brown = colorOf(f.blooms, i);
    // It moves from its own colour toward brown, so the red grows over the blue.
    expect(gap(early, original)).toBeLessThan(gap(brown, original));
    expect(brown.r).toBeGreaterThan(brown.b);
    expect(scaleOf(f.blooms, i)).toBeGreaterThan(0.05);
    f.update(frame({ gameTime: total * 0.9, nature: game.site.nature.settings }));
    expect(scaleOf(f.blooms, i)).toBeLessThan(0.05);
    game.site.nature.flowerState[i] = 2;
    f.update(frame({ gameTime: total + 1, nature: game.site.nature.settings }));
    expect(scaleOf(f.blooms, i)).toBe(0);
    expect(scaleOf(f.stems, i)).toBe(0);
    expect(f.standing).toBe(game.site.map.flowers.length - 1);
  });

  it('comes back, in its own colour, when the canal is undone, and leaves its neighbours alone', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const i = 12;
    const neighbour = matrixOf(f.blooms, i + 1).clone();
    const original = colorOf(f.blooms, i).clone();
    game.site.nature.flowerState[i] = 1;
    game.site.nature.flowerT0[i] = 0;
    f.update(frame({ gameTime: 1.5, nature: game.site.nature.settings }));
    game.site.nature.flowerState[i] = 2;
    f.update(frame({ gameTime: 5, nature: game.site.nature.settings }));
    game.site.nature.flowerState[i] = 0;
    f.update(frame({ gameTime: 5, nature: game.site.nature.settings }));
    expect(scaleOf(f.blooms, i)).toBeGreaterThan(0.05);
    expect(colorOf(f.blooms, i).getHex()).toBe(original.getHex());
    expect(matrixOf(f.blooms, i + 1).equals(neighbour)).toBe(true);
  });

  it('takes as long as the wilting time setting says', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    game.site.nature.flowerState[3] = 1;
    game.site.nature.flowerT0[3] = 0;
    const nature = { ...game.site.nature.settings, wiltTime: 1 };
    f.update(frame({ gameTime: 0.3, nature: nature }));
    expect(scaleOf(f.blooms, 3)).toBeGreaterThan(0.05);
    f.update(frame({ gameTime: 1.1, nature: nature }));
    expect(scaleOf(f.blooms, 3)).toBe(0);
  });
});

describe('FlowerField: flowers the survey has marked (nature AC-11)', () => {
  it('hides a marked standing flower, and draws it again once unmarked', () => {
    const { game } = meadow();
    let marked: ReadonlySet<number> = new Set([2, 6]);
    const f = new FlowerField(game.site, () => marked);
    for (const m of [f.stems, f.blooms]) {
      expect(scaleOf(m, 2)).toBe(0);
      expect(scaleOf(m, 6)).toBe(0);
      expect(scaleOf(m, 3)).toBeGreaterThan(0);
    }
    marked = new Set([6]);
    f.update(frame());
    expect(scaleOf(f.stems, 2)).toBeGreaterThan(0);
    expect(scaleOf(f.blooms, 6)).toBe(0);
  });
});
