import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { treeParams } from '../src/core/nature';
import { TreeField } from '../src/view/trees';
import { buildTree } from '../src/view/village';
import { frame, makeGame } from './helpers';

const woody = (seed = 7) =>
  makeGame(seed, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  });

const matrixOf = (m: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const out = new THREE.Matrix4();
  m.getMatrixAt(i, out);
  return out;
};
const posOf = (m: THREE.InstancedMesh, i: number): THREE.Vector3 =>
  new THREE.Vector3().setFromMatrixPosition(matrixOf(m, i));
const scaleOf = (m: THREE.InstancedMesh, i: number): number =>
  new THREE.Vector3().setFromMatrixScale(matrixOf(m, i)).x;

describe('TreeField', () => {
  it('draws every tree in the map with three instanced meshes', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const n = game.site.map.trees.length;
    expect(n).toBeGreaterThan(300);
    for (const m of [f.trunks, f.crowns, f.tops]) {
      expect(m.count).toBe(n);
      expect(m.castShadow).toBe(true);
    }
    expect(f.group.children).toHaveLength(3);
    expect(f.standing).toBe(n);
  });

  it('puts each tree on the ground where the map says', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    for (const i of [0, 5, 100, 200, game.site.map.trees.length - 1]) {
      const t = game.site.map.trees[i] as { x: number; z: number };
      const p = posOf(f.trunks, i);
      expect(p.x).toBeCloseTo(t.x);
      expect(p.z).toBeCloseTo(t.z);
      expect(p.y).toBeCloseTo(game.site.hm.groundAt(t.x, t.z));
    }
  });

  it('looks exactly like the village trees: same size, same colours', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    for (const i of [0, 3, 8, 13]) {
      const t = game.site.map.trees[i] as { x: number; z: number; seed: number };
      const p = treeParams(t.seed);
      expect(scaleOf(f.trunks, i)).toBeCloseTo(p.scale);
      const old = buildTree(t.x, 0, t.z, t.seed);
      expect(old.scale.x).toBeCloseTo(p.scale);
      const c = new THREE.Color();
      f.crowns.getColorAt(i, c);
      const leaf = (old.children[1] as THREE.Mesh).material as THREE.MeshStandardMaterial;
      expect(c.getHex()).toBe(leaf.color.getHex());
      const top = new THREE.Color();
      f.tops.getColorAt(i, top);
      expect(top.getHex()).toBe(
        ((old.children[2] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.getHex(),
      );
      // The crown sits two units up on a standing tree, scaled with the tree.
      expect(posOf(f.crowns, i).y - posOf(f.trunks, i).y).toBeCloseTo(2 * p.scale);
    }
  });

  it('mixes light and dark foliage and sizes across the woods', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const colours = new Set<number>();
    const sizes = new Set<string>();
    const c = new THREE.Color();
    for (let i = 0; i < game.site.map.trees.length; i++) {
      f.crowns.getColorAt(i, c);
      colours.add(c.getHex());
      sizes.add(scaleOf(f.trunks, i).toFixed(2));
    }
    expect(colours.size).toBe(2);
    expect(sizes.size).toBeGreaterThan(10);
  });

  it('stays upright and still until its turn to be chopped', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const before = matrixOf(f.crowns, 50).clone();
    f.update(frame({ gameTime: 10, nature: game.site.nature.settings }));
    expect(matrixOf(f.crowns, 50).equals(before)).toBe(true);
  });

  /** Put a tree into the clearing state by hand, and step the field through its chopping. */
  function chopOne(i: number): {
    game: ReturnType<typeof woody>['game'];
    field: TreeField;
    top: (t: number) => THREE.Vector3;
    trunk: (t: number) => THREE.Matrix4;
  } {
    const { game } = woody();
    const field = new TreeField(game.site);
    game.site.nature.treeState[i] = 1;
    game.site.nature.treeT0[i] = 0;
    game.site.nature.treeFall[i] = [1, 0];
    return {
      game,
      field,
      top: (t) => {
        field.update(frame({ gameTime: t, nature: game.site.nature.settings }));
        return posOf(field.tops, i);
      },
      trunk: (t) => {
        field.update(frame({ gameTime: t, nature: game.site.nature.settings }));
        return matrixOf(field.trunks, i);
      },
    };
  }

  it('shakes under the axe, then falls away from the canal and ends up lying down', () => {
    const { game, field, top } = chopOne(20);
    const t = game.site.map.trees[20] as { x: number; z: number };
    const base = new THREE.Vector3(t.x, game.site.hm.groundAt(t.x, t.z), t.z);
    const total = game.site.nature.settings.chopTime;
    const upright = top(-1).clone();
    expect(upright.y - base.y).toBeGreaterThan(2.5);
    // While chopping it wobbles slightly but stays upright.
    let wobble = 0;
    for (let s = 0.02; s < total * 0.29; s += 0.02) {
      const p = top(s);
      wobble = Math.max(wobble, Math.abs(p.x - upright.x));
      expect(p.y - base.y).toBeGreaterThan(2.4);
    }
    expect(wobble).toBeGreaterThan(0.01);
    // Falling: lower and lower, toward +x, the way it was told to fall.
    let last = top(total * 0.31).y;
    for (let s = total * 0.33; s <= total * 0.62; s += total * 0.03) {
      const y = top(s).y;
      expect(y).toBeLessThanOrEqual(last + 1e-3);
      last = y;
    }
    const lying = top(total * 0.7);
    expect(lying.y - base.y).toBeLessThan(0.5);
    expect(lying.x - base.x).toBeGreaterThan(2.4);
    expect(Math.abs(lying.z - base.z)).toBeLessThan(0.3);
    void field;
  });

  it('fades the felled tree away, and it is gone at the end', () => {
    const { game, field, trunk } = chopOne(20);
    const total = game.site.nature.settings.chopTime;
    const s1 = new THREE.Vector3().setFromMatrixScale(trunk(total * 0.75)).x;
    const s2 = new THREE.Vector3().setFromMatrixScale(trunk(total * 0.9)).x;
    const s3 = new THREE.Vector3().setFromMatrixScale(trunk(total * 0.99)).x;
    expect(s2).toBeLessThan(s1);
    expect(s3).toBeLessThan(s2);
    game.site.nature.treeState[20] = 2;
    field.update(frame({ gameTime: total + 1, nature: game.site.nature.settings }));
    expect(scaleOf(field.trunks, 20)).toBe(0);
    expect(scaleOf(field.crowns, 20)).toBe(0);
    expect(field.standing).toBe(game.site.map.trees.length - 1);
  });

  it('grows back when the canal is undone, and leaves the other trees alone throughout', () => {
    const { game, field } = chopOne(20);
    const other = matrixOf(field.crowns, 21).clone();
    game.site.nature.treeState[20] = 2;
    field.update(frame({ gameTime: 9, nature: game.site.nature.settings }));
    expect(scaleOf(field.crowns, 20)).toBe(0);
    game.site.nature.treeState[20] = 0;
    field.update(frame({ gameTime: 9, nature: game.site.nature.settings }));
    expect(scaleOf(field.crowns, 20)).toBeGreaterThan(1);
    expect(matrixOf(field.crowns, 21).equals(other)).toBe(true);
  });

  it('takes as long as the chopping time setting says', () => {
    const { game, field } = chopOne(20);
    const nature = { ...game.site.nature.settings, chopTime: 1 };
    field.update(frame({ gameTime: 0.2, nature: nature }));
    expect(scaleOf(field.trunks, 20)).toBeGreaterThan(0.8);
    field.update(frame({ gameTime: 1.2, nature: nature }));
    expect(scaleOf(field.trunks, 20)).toBe(0);
  });
});

describe('TreeField: trees the survey has marked (nature AC-9)', () => {
  it('hides a marked standing tree, and draws it again once unmarked', () => {
    const { game } = woody();
    let marked: ReadonlySet<number> = new Set([4, 9]);
    const f = new TreeField(game.site, () => marked);
    for (const m of [f.trunks, f.crowns, f.tops]) {
      expect(scaleOf(m, 4)).toBe(0);
      expect(scaleOf(m, 9)).toBe(0);
      expect(scaleOf(m, 5)).toBeGreaterThan(0);
    }
    marked = new Set([9]);
    f.update(frame());
    const p = treeParams((game.site.map.trees[4] as { seed: number }).seed);
    expect(scaleOf(f.trunks, 4)).toBeCloseTo(p.scale);
    expect(scaleOf(f.trunks, 9)).toBe(0);
  });
});
