import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { treeParams } from '../src/core/nature';
import { TreeField, treeHeight } from '../src/view/trees';
import { TREE_UNIFORMS } from '../src/view/treeMaterial';
import { frame, makeGame } from './helpers';

const woody = (seed = 7) =>
  makeGame(seed, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  });

const posOf = (f: TreeField, i: number): THREE.Vector3 =>
  new THREE.Vector3().setFromMatrixPosition(f.matrixOf(i));
/** Where the top of a tree is: its shape is one unit high. */
const topOf = (f: TreeField, i: number): THREE.Vector3 =>
  new THREE.Vector3(0, 1, 0).applyMatrix4(f.matrixOf(i));
const scaleOf = (f: TreeField, i: number): number =>
  new THREE.Vector3().setFromMatrixScale(f.matrixOf(i)).x;

describe('TreeField', () => {
  it('draws every tree in the map with a few instanced meshes', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const n = game.site.map.trees.length;
    expect(n).toBeGreaterThan(300);
    expect(f.meshes.reduce((sum, m) => sum + m.count, 0)).toBe(n);
    expect(f.meshes.length).toBeLessThanOrEqual(9);
    expect(f.group.children).toHaveLength(f.meshes.length);
    for (const m of f.meshes) expect(m.castShadow).toBe(true);
    expect(f.standing).toBe(n);
  });

  it('puts each tree on the ground where the map says', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    for (const i of [0, 5, 100, 200, game.site.map.trees.length - 1]) {
      const t = game.site.map.trees[i] as { x: number; z: number };
      const p = posOf(f, i);
      expect(p.x).toBeCloseTo(t.x);
      expect(p.z).toBeCloseTo(t.z);
      expect(p.y).toBeCloseTo(game.site.hm.groundAt(t.x, t.z));
    }
  });

  it('look-and-feel AC-11: stands every kind of tree as high as trees always were', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    for (let i = 0; i < 60; i++) {
      const t = game.site.map.trees[i] as { x: number; z: number; seed: number };
      const p = treeParams(t.seed);
      expect(treeHeight(t.seed)).toBeCloseTo((2.9 + p.top) * p.scale);
      expect(topOf(f, i).y - posOf(f, i).y).toBeCloseTo(treeHeight(t.seed));
    }
    for (const m of f.meshes) expect(m.geometry.boundingBox?.max.y).toBeCloseTo(1);
  });

  it('look-and-feel AC-15: recolours the leaves and bark live', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const fr = frame({ nature: game.site.nature.settings });
    f.update({
      ...fr,
      cfg: { ...fr.cfg, look: { ...fr.cfg.look, leafLight: '#ff0000', bark: '#0000ff' } },
    });
    expect(TREE_UNIFORMS.uLeafLight.value.getHexString()).toBe('ff0000');
    expect(TREE_UNIFORMS.uBark.value.getHexString()).toBe('0000ff');
  });

  it('stays upright and still until its turn to be chopped', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const before = f.matrixOf(50).clone();
    f.update(frame({ gameTime: 10, nature: game.site.nature.settings }));
    expect(f.matrixOf(50).equals(before)).toBe(true);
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
        return topOf(field, i);
      },
      trunk: (t) => {
        field.update(frame({ gameTime: t, nature: game.site.nature.settings }));
        return field.matrixOf(i);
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
    expect(scaleOf(field, 20)).toBe(0);
    expect(field.standing).toBe(game.site.map.trees.length - 1);
  });

  it('grows back when the canal is undone, and leaves the other trees alone throughout', () => {
    const { game, field } = chopOne(20);
    const other = field.matrixOf(21).clone();
    game.site.nature.treeState[20] = 2;
    field.update(frame({ gameTime: 9, nature: game.site.nature.settings }));
    expect(scaleOf(field, 20)).toBe(0);
    game.site.nature.treeState[20] = 0;
    field.update(frame({ gameTime: 9, nature: game.site.nature.settings }));
    expect(scaleOf(field, 20)).toBeGreaterThan(1);
    expect(field.matrixOf(21).equals(other)).toBe(true);
  });

  it('takes as long as the chopping time setting says', () => {
    const { game, field } = chopOne(20);
    const nature = { ...game.site.nature.settings, chopTime: 1 };
    field.update(frame({ gameTime: 0.2, nature: nature }));
    expect(scaleOf(field, 20)).toBeGreaterThan(0.8);
    field.update(frame({ gameTime: 1.2, nature: nature }));
    expect(scaleOf(field, 20)).toBe(0);
  });
});

describe('TreeField: trees the survey has marked (nature AC-9)', () => {
  it('hides a marked standing tree, and draws it again once unmarked', () => {
    const { game } = woody();
    let marked: ReadonlySet<number> = new Set([4, 9]);
    const f = new TreeField(game.site, () => marked);
    expect(scaleOf(f, 4)).toBe(0);
    expect(scaleOf(f, 9)).toBe(0);
    expect(scaleOf(f, 5)).toBeGreaterThan(0);
    marked = new Set([9]);
    f.update(frame());
    const { seed } = game.site.map.trees[4] as { seed: number };
    expect(scaleOf(f, 4)).toBeCloseTo(treeHeight(seed));
    expect(scaleOf(f, 9)).toBe(0);
  });
});

describe('look-and-feel AC-26: trees off screen', () => {
  const sightOf = (camera: THREE.Camera): THREE.Frustum => {
    camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(
        (camera as THREE.PerspectiveCamera).projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
  };
  /** The places and shades of the trees a mesh draws, in no order. */
  const drawn = (f: TreeField): Set<string> => {
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    return new Set(
      f.meshes.flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, k) => {
          mesh.getMatrixAt(k, m);
          mesh.getColorAt(k, c);
          return [...m.elements, c.r].map((v) => v.toFixed(3)).join();
        }),
      ),
    );
  };

  it('are left out, while every tree with any part in view is drawn as it was', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const all = drawn(f);
    const camera = new THREE.PerspectiveCamera(45, 0.5, 0.5, 900);
    for (const [x, z] of [
      [0, 0],
      [40, -30],
      [-50, 20],
    ] as const) {
      camera.position.set(x, 30, z + 30);
      camera.lookAt(x, 5, z);
      const sight = sightOf(camera);
      f.update(frame({ sight, nature: game.site.nature.settings }));
      const seen = drawn(f);
      expect(seen.size).toBeLessThan(all.size / 2);
      for (const s of seen) expect(all.has(s)).toBe(true);
      // Any tree with its foot or top on screen is there.
      for (let i = 0; i < game.site.map.trees.length; i++) {
        const at = f.matrixOf(i);
        const foot = posOf(f, i);
        const top = topOf(f, i);
        if (!sight.containsPoint(foot) && !sight.containsPoint(top)) continue;
        const key = [...at.elements.slice(12, 15)].map((v) => v.toFixed(3)).join();
        expect([...seen].some((s) => s.includes(key))).toBe(true);
      }
    }
    f.update(frame({ nature: game.site.nature.settings }));
    expect(drawn(f)).toEqual(all);
  });

  it('still cast their shadows', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const camera = new THREE.PerspectiveCamera(45, 0.5, 0.5, 900);
    camera.position.set(0, 1000, 0);
    f.update(frame({ sight: sightOf(camera), nature: game.site.nature.settings }));
    const total = (): number => f.meshes.reduce((n, m) => n + m.count, 0);
    expect(total()).toBeLessThan(game.site.map.trees.length);
    const call = (m: THREE.InstancedMesh, when: 'onBeforeShadow' | 'onAfterShadow'): void =>
      (m[when] as unknown as () => void)();
    for (const m of f.meshes) call(m, 'onBeforeShadow');
    expect(total()).toBe(game.site.map.trees.length);
    for (const m of f.meshes) call(m, 'onAfterShadow');
    expect(total()).toBeLessThan(game.site.map.trees.length);
  });

  it('do not have the shadows drawn again as they come and go', () => {
    const { game } = woody();
    const f = new TreeField(game.site);
    const casts = (): number[] => f.meshes.map((m) => m.userData.castRevision as number);
    const before = casts();
    const camera = new THREE.PerspectiveCamera(45, 0.5, 0.5, 900);
    f.update(frame({ sight: sightOf(camera), nature: game.site.nature.settings }));
    expect(casts()).toEqual(before);
  });
});
