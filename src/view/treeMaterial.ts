import * as THREE from 'three';
import type { Config } from '../core/config';
import type { TreeKind } from '../core/treeKinds';
import { leafTextures } from './leafTexture';
import { sunlit } from './sunlit';

/** The foliage and bark colours, shared by every kind of tree. */
export const TREE_UNIFORMS = {
  uLeafLight: { value: new THREE.Color() },
  uLeafDark: { value: new THREE.Color() },
  uBark: { value: new THREE.Color() },
};

/** Colour the trees as the look settings say. */
export function applyTreeColors(look: Config['look']): void {
  TREE_UNIFORMS.uLeafLight.value.set(look.leafLight);
  TREE_UNIFORMS.uLeafDark.value.set(look.leafDark);
  TREE_UNIFORMS.uBark.value.set(look.bark);
}

/**
 * Leaves and bark in one material. `aLeaf` says how lit a corner is and whether it is leaf or
 * bark. A leaf runs from the dark colour to the light one, dab by dab; a willow's are silvered.
 */
export function treeMaterial(kind: TreeKind): THREE.MeshStandardMaterial {
  const textures = leafTextures();
  const willow = kind === 'willow';
  const mat = new THREE.MeshStandardMaterial({
    roughness: 1,
    map: willow ? textures.hanging : textures.round,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  return sunlit(mat, {
    name: willow ? 'tree-silver' : 'tree',
    uniforms: TREE_UNIFORMS,
    vertexDecl: 'attribute vec2 aLeaf;\nvarying vec2 vLeaf;',
    vertexBegin: '#include <begin_vertex>\nvLeaf = aLeaf;',
    fragmentDecl:
      'uniform vec3 uLeafLight;\nuniform vec3 uLeafDark;\nuniform vec3 uBark;\nvarying vec2 vLeaf;',
    color: /* glsl */ `
    {
      float dab = texture2D(map, vMapUv).r - 0.5;
      float stroke = uBrushStrength * (texture2D(uBrush, (vLand.xz + vLand.y * vec2(0.7, 1.1)) / 7.0).r - 0.5);
      float tone = clamp(vLeaf.x + 0.55 * min(1.0, uBrushStrength) * dab + 0.5 * stroke, 0.0, 1.0);
      vec3 leaf = mix(uLeafDark, uLeafLight, smoothstep(0.08, 0.95, tone));
      ${
        willow
          ? `float grey = dot(leaf, vec3(0.30, 0.59, 0.11));
      leaf = mix(leaf, vec3(0.90, 1.10, 0.74) * grey * 1.22 + 0.006, 0.42);`
          : ''
      }
      #ifdef USE_INSTANCING_COLOR
        leaf *= vColor;
      #endif
      diffuseColor.rgb = mix(uBark * (1.0 + 1.1 * stroke), leaf, step(0.5, vLeaf.y));
    }`,
    // Leaves are lit as part of their clump, whichever side of the card shows.
    normal: 'normal = normalize(vNormal);',
  });
}
