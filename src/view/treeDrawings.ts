import * as THREE from 'three';
import { treeParams } from '../core/nature';
import type { Site } from '../core/site';
import { TREE_DRAWING, treeDrawingTexture } from './inkTextures';
import type { PaperSubject } from './paperCutouts';

/**
 * Trees on paper (nature AC-9, AC-10): an ink elevation of a tree, at the tree's size and as wide
 * as its crown, turned as the 3D tree is. Light and dark trees are hatched differently, so there
 * are two drawings: 0 for light, 1 for dark.
 */
export function treePaper(site: Site): PaperSubject {
  const rot = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const placements = site.map.trees.map((t) => {
    const p = treeParams(t.seed);
    const s = p.scale;
    // As wide as the 3D tree's crown, with the paper's margin; its height is the drawing's.
    const across = ((p.crown + 0.2) * 2 * s) / TREE_DRAWING.width;
    rot.setFromAxisAngle(up, p.spin);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(t.x, site.hm.groundAt(t.x, t.z), t.z),
      rot,
      new THREE.Vector3(across, s, across),
    );
    return { matrix, variant: p.dark ? 1 : 0 };
  });
  return {
    kind: 'trees',
    card: TREE_DRAWING,
    variants: 2,
    texture: (variant, colours) => treeDrawingTexture(variant === 1, colours),
    placements,
  };
}
