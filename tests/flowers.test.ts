import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FLOWER_COLORS } from '../src/core/nature';
import { BLOOM_COLORS, FlowerField } from '../src/view/flowers';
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

  it('paints each bloom in a duller version of its paper drawing, close to its hue', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const hsl = (c: THREE.Color) => c.getHSL({ h: 0, s: 0, l: 0 });
    expect(BLOOM_COLORS).toHaveLength(FLOWER_COLORS.length);
    BLOOM_COLORS.forEach((c, i) => {
      const paper = hsl(new THREE.Color(FLOWER_COLORS[i]));
      const bloom = hsl(new THREE.Color(c));
      expect(bloom.s).toBeLessThan(paper.s);
      // The near-white has no hue to speak of.
      if (i === 2) return;
      const apart = Math.abs(bloom.h - paper.h);
      expect(Math.min(apart, 1 - apart)).toBeLessThan(0.05);
    });
    const shown = new Set<string>();
    for (let i = 0; i < game.site.map.flowers.length; i++)
      shown.add(colorOf(f.blooms, i).getHexString().slice(0, 2));
    expect(shown.size).toBeGreaterThan(3);
  });

  it('look-and-feel AC-15: takes the stems from the low grass, live', () => {
    const { game } = meadow();
    const f = new FlowerField(game.site);
    const before = colorOf(f.stems, 3);
    expect(before.g).toBeGreaterThan(before.b);
    const fr = frame({ nature: game.site.nature.settings });
    f.update({ ...fr, cfg: { ...fr.cfg, look: { ...fr.cfg.look, grassLow: '#0000ff' } } });
    const after = colorOf(f.stems, 3);
    expect(after.b).toBeGreaterThan(0.3);
    expect(after.g).toBe(0);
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
