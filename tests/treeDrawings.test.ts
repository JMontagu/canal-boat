import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Felled } from '../src/core/clearingPreview';
import { treeParams } from '../src/core/nature';
import { TreeDrawings } from '../src/view/treeDrawings';
import { makeGame } from './helpers';

const woody = () =>
  makeGame(7, (c) => {
    c.nature.treeDensity = 1;
  });

const matrixAt = (m: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const out = new THREE.Matrix4();
  m.getMatrixAt(i, out);
  return out;
};
const shown = (d: TreeDrawings, i: number): boolean =>
  d.meshes.some((m) => new THREE.Vector3().setFromMatrixScale(matrixAt(m, i)).y > 0);

describe('TreeDrawings: the survey draws the trees it would fell on paper (nature AC-9)', () => {
  it('stands a paper tree on each marked tree, at its size, and none elsewhere', () => {
    const { game } = woody();
    let felled: Felled = { trees: new Set([3, 40]), flowers: new Set(), revision: 1 };
    const d = new TreeDrawings(game.site, () => felled);
    d.update();
    expect(d.count).toBe(2);
    const n = game.site.map.trees.length;
    for (let i = 0; i < n; i++) expect(shown(d, i)).toBe(i === 3 || i === 40);
    // On the tree's foot, as tall as the tree's scale says, in the mesh for its foliage.
    const t = game.site.map.trees[3] as { x: number; z: number; seed: number };
    const p = treeParams(t.seed);
    const mesh = d.meshes[p.dark ? 1 : 0];
    const pos = new THREE.Vector3().setFromMatrixPosition(matrixAt(mesh, 3));
    expect(pos.x).toBeCloseTo(t.x);
    expect(pos.z).toBeCloseTo(t.z);
    expect(pos.y).toBeCloseTo(game.site.hm.groundAt(t.x, t.z));
    expect(new THREE.Vector3().setFromMatrixScale(matrixAt(mesh, 3)).y).toBeCloseTo(p.scale);

    // The line moves away: the paper trees go.
    felled = { trees: new Set(), flowers: new Set(), revision: 2 };
    d.update();
    expect(d.count).toBe(0);
    expect(shown(d, 3) || shown(d, 40)).toBe(false);
  });

  it('is two crossed cards, so it reads from any side', () => {
    const { game } = woody();
    const d = new TreeDrawings(game.site, () => ({
      trees: new Set<number>(),
      flowers: new Set<number>(),
      revision: 0,
    }));
    const geo = d.meshes[0].geometry;
    expect(geo.getAttribute('position').count).toBe(8);
    geo.computeBoundingBox();
    const box = geo.boundingBox as THREE.Box3;
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.x - box.min.x).toBeCloseTo(box.max.z - box.min.z);
  });
});
