import * as THREE from 'three';
import { byKind } from '../core/clearables';
import type { Felled } from '../core/clearingPreview';
import { FLOWER_COLORS, type Flower, type TreeSpec } from '../core/nature';
import { flowerPaper } from '../view/flowerDrawings';
import { FlowerField } from '../view/flowers';
import { createArchBridge } from '../view/masonry';
import { PaperCutouts } from '../view/paperCutouts';
import { treePaper } from '../view/treeDrawings';
import { TreeField } from '../view/trees';
import type { View } from '../view/view';
import { flatSite } from './flatSite';

/** One entity set out on the studio's ground: what to add to the scene, and what to frame. */
export interface StudioScene {
  group: THREE.Object3D;
  /** Views to update each frame, as `World` would. */
  views: View[];
  /** The middle of what is shown, and a radius that takes it all in, for the cameras. */
  focus: { center: THREE.Vector3; radius: number };
}

/**
 * Something to look at in the studio: an entity, or a few variants of it side by side, drawn by
 * the game's own view code on flat checkered ground. Add one here for each new entity, before it
 * goes into the world.
 */
export interface StudioSubject {
  id: string;
  title: string;
  /** What the sheet shows, for whoever reviews it. */
  notes: string;
  build(): StudioScene;
}

/** `n` items in a row along x, `gap` apart, centred on the origin, at depth `z`. */
function row(n: number, gap: number, z = 0): Array<{ x: number; z: number }> {
  return Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * gap, z }));
}

function group(...objects: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...objects);
  return g;
}

/** Tree seeds that between them show light and dark foliage and the range of sizes. */
const TREE_SEEDS = [3, 11, 24, 40, 57, 71];
const TREE_GAP = 5;
const FLOWER_GAP = 0.6;

const trees = (z = 0): TreeSpec[] =>
  row(TREE_SEEDS.length, TREE_GAP, z).map((p, i) => ({ ...p, seed: TREE_SEEDS[i] as number }));
const flowers = (z = 0): Flower[] =>
  row(FLOWER_COLORS.length, FLOWER_GAP, z).map((p, i) => ({
    ...p,
    seed: 101 + i * 7,
    color: i,
    patch: 0,
  }));

export const SUBJECTS: readonly StudioSubject[] = [
  {
    id: 'trees',
    title: 'Trees',
    notes: 'Six woodland trees, light and dark foliage, across the range of sizes.',
    build: () => {
      const site = flatSite({ trees: trees() });
      const field = new TreeField(site);
      return {
        group: field.group,
        views: [field],
        focus: { center: new THREE.Vector3(0, 2, 0), radius: 16 },
      };
    },
  },
  {
    id: 'tree-paper',
    title: 'Trees on paper',
    notes:
      'The survey’s paper trees (front row) beside the 3D trees they stand for (back row), the same seeds.',
    build: () => {
      const site = flatSite({ trees: [...trees(3), ...trees(-3)] });
      const n = TREE_SEEDS.length;
      // The front row on paper, the back row in 3D.
      const front = new Set([...Array(n).keys()]);
      const marked = (): Felled => ({
        marked: byKind((k) => (k === 'trees' ? front : new Set<number>())),
        revision: 1,
      });
      const field = new TreeField(site, () => front);
      const paper = new PaperCutouts(treePaper(site), marked);
      return {
        group: group(field.group, paper.group),
        views: [field, paper],
        focus: { center: new THREE.Vector3(0, 2, 0), radius: 17 },
      };
    },
  },
  {
    id: 'flowers',
    title: 'Wildflowers',
    notes: 'One wildflower of each colour.',
    build: () => {
      const site = flatSite({ flowers: flowers() });
      const field = new FlowerField(site);
      return {
        group: field.group,
        views: [field],
        focus: { center: new THREE.Vector3(0, 0.25, 0), radius: 2 },
      };
    },
  },
  {
    id: 'flower-paper',
    title: 'Wildflowers on paper',
    notes:
      'The survey’s paper flowers at true size (front row) beside the 3D flowers they stand for (back row).',
    build: () => {
      const site = flatSite({ flowers: [...flowers(0.4), ...flowers(-0.4)] });
      const front = new Set([...Array(FLOWER_COLORS.length).keys()]);
      const field = new FlowerField(site, () => front);
      const paper = new PaperCutouts(flowerPaper(site), () => ({
        marked: byKind((k) => (k === 'flowers' ? front : new Set<number>())),
        revision: 1,
      }));
      return {
        group: group(field.group, paper.group),
        views: [field, paper],
        focus: { center: new THREE.Vector3(0, 0.25, 0), radius: 2.2 },
      };
    },
  },
  {
    id: 'path-bridge',
    title: 'Village path bridge',
    notes: 'A stone arch bridge as the masons build it over the canal, at the default size.',
    build: () => ({
      // The canal runs across the view, so the front camera sees the arch.
      group: createArchBridge({ x: 0, z: 0 }, { x: 0, z: 1 }, 0),
      views: [],
      focus: { center: new THREE.Vector3(0, 1, 0), radius: 7 },
    }),
  },
];

/** The subject with this id, or undefined. */
export function subject(id: string): StudioSubject | undefined {
  return SUBJECTS.find((s) => s.id === id);
}
