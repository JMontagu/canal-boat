import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { byKind } from '../src/core/clearables';
import type { Felled } from '../src/core/clearingPreview';
import { treeParams } from '../src/core/nature';
import { MARKED, markedState, PaperCutouts, type PaperSubject } from '../src/view/paperCutouts';
import { treePaper } from '../src/view/treeDrawings';
import { makeGame } from './helpers';

const woody = () =>
  makeGame(7, (c) => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  });

const matrixAt = (m: THREE.InstancedMesh, i: number): THREE.Matrix4 => {
  const out = new THREE.Matrix4();
  m.getMatrixAt(i, out);
  return out;
};
const scaleY = (m: THREE.InstancedMesh, i: number): number =>
  new THREE.Vector3().setFromMatrixScale(matrixAt(m, i)).y;
const shown = (d: PaperCutouts, i: number): boolean => d.meshes.some((m) => scaleY(m, i) > 0);

/** Marked sets for a test: `trees` and `flowers` as given, the rest empty. */
const felledOf = (
  revision: number,
  marked: { trees?: number[]; flowers?: number[] } = {},
): Felled => ({
  marked: byKind((k) => new Set(marked[k] ?? [])),
  revision,
});

/** A made-up kind of three items in a row, two drawings, for the generic view. */
const subject = (): PaperSubject => ({
  kind: 'flowers',
  card: { width: 1, height: 2 },
  variants: 2,
  texture: () => null,
  placements: [0, 1, 2].map((i) => ({
    matrix: new THREE.Matrix4().makeTranslation(i, 0, 0),
    variant: i % 2,
  })),
});

describe('PaperCutouts: the survey draws what it would clear on paper (nature AC-9)', () => {
  it('shows exactly the marked items of its kind, each in the mesh for its drawing', () => {
    let felled = felledOf(1, { flowers: [1, 2], trees: [0] });
    const d = new PaperCutouts(subject(), () => felled);
    d.update();
    expect(d.count).toBe(2);
    expect([0, 1, 2].map((i) => shown(d, i))).toEqual([false, true, true]);
    expect(scaleY(d.meshes[1] as THREE.InstancedMesh, 1)).toBe(1);
    expect(scaleY(d.meshes[0] as THREE.InstancedMesh, 1)).toBe(0);
    expect(scaleY(d.meshes[0] as THREE.InstancedMesh, 2)).toBe(1);

    // The line moves away: the cut-outs go.
    felled = felledOf(2);
    d.update();
    expect(d.count).toBe(0);
    expect([0, 1, 2].some((i) => shown(d, i))).toBe(false);
  });

  it('redraws only when the marks change', () => {
    let felled = felledOf(1, { flowers: [0] });
    const d = new PaperCutouts(subject(), () => felled);
    d.update();
    // A new set under the same revision is not looked at.
    felled = { ...felledOf(1, { flowers: [2] }) };
    d.update();
    expect(shown(d, 0)).toBe(true);
    expect(shown(d, 2)).toBe(false);
  });

  it('is two crossed cards of the subject’s size, so it reads from any side', () => {
    const d = new PaperCutouts(subject(), () => felledOf(0));
    const geo = (d.meshes[0] as THREE.InstancedMesh).geometry;
    expect(geo.getAttribute('position').count).toBe(8);
    geo.computeBoundingBox();
    const box = geo.boundingBox as THREE.Box3;
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeCloseTo(2);
    expect(box.max.x - box.min.x).toBeCloseTo(box.max.z - box.min.z);
  });

  it('tells a 3D view to hide standing marked items only', () => {
    const marked = new Set([4]);
    expect(markedState(0, 4, marked)).toBe(MARKED);
    expect(markedState(0, 5, marked)).toBe(0);
    expect(markedState(1, 4, marked)).toBe(1);
    expect(markedState(2, 4, marked)).toBe(2);
  });
});

describe('treePaper: trees on paper (nature AC-9)', () => {
  it('stands each paper tree on its tree’s foot, at its size, with its light or dark drawing', () => {
    const { game } = woody();
    const s = treePaper(game.site);
    expect(s.kind).toBe('trees');
    expect(s.placements).toHaveLength(game.site.map.trees.length);
    const t = game.site.map.trees[3] as { x: number; z: number; seed: number };
    const p = treeParams(t.seed);
    const { matrix, variant } = s.placements[3] as (typeof s.placements)[number];
    expect(variant).toBe(p.dark ? 1 : 0);
    const pos = new THREE.Vector3().setFromMatrixPosition(matrix);
    expect(pos.x).toBeCloseTo(t.x);
    expect(pos.z).toBeCloseTo(t.z);
    expect(pos.y).toBeCloseTo(game.site.hm.groundAt(t.x, t.z));
    expect(new THREE.Vector3().setFromMatrixScale(matrix).y).toBeCloseTo(p.scale);

    const d = new PaperCutouts(s, () => felledOf(1, { trees: [3, 40] }));
    d.update();
    expect(d.count).toBe(2);
    for (let i = 0; i < s.placements.length; i++) expect(shown(d, i)).toBe(i === 3 || i === 40);
  });
});
