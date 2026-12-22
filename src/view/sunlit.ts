import * as THREE from 'three';
import { applyBrushwork, BRUSH_GLSL, BRUSH_UNIFORMS } from './brushwork';
import { CLOUD_GLSL, cloudShade } from './cloudShade';
import { applySky } from './sky';
import type { View } from './view';

/** What a painted material adds to three's standard shader. */
export interface PaintPatch {
  /** Names the shader: materials with the same name must have the same patch. */
  name: string;
  uniforms?: Record<string, THREE.IUniform>;
  vertexDecl?: string;
  /** Replaces `begin_vertex`; it must set `transformed`. */
  vertexBegin?: string;
  fragmentDecl?: string;
  /** Runs once the material's own colour is known, to change `diffuseColor`. */
  color?: string;
  /** Runs once the shading `normal` is known, to change it. */
  normal?: string;
}

/**
 * Put a lit material under the drifting cloud shade, and paint it if a patch is given. The shader
 * gets `vLand`, the point's place in the world, and `brushed`, `softNoise` and `sunThrough`.
 * Everything the sun lights goes through here; paper and ink are unlit, so clouds never dim them.
 */
export function sunlit<T extends THREE.MeshStandardMaterial | THREE.MeshLambertMaterial>(
  mat: T,
  patch?: PaintPatch,
): T {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, BRUSH_UNIFORMS, cloudShade.uniforms, patch?.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vLand;\n${patch?.vertexDecl ?? ''}`,
      )
      .replace('#include <begin_vertex>', patch?.vertexBegin ?? '#include <begin_vertex>')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 land = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            land = instanceMatrix * land;
          #endif
          vLand = (modelMatrix * land).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vLand;\n${BRUSH_GLSL}${CLOUD_GLSL}${patch?.fragmentDecl ?? ''}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${patch?.color ?? ''}`)
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>\n${patch?.normal ?? ''}`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        `#include <lights_fragment_begin>
        {
          float through = sunThrough(vLand.xz);
          reflectedLight.directDiffuse *= through;
          reflectedLight.directSpecular *= through;
        }`,
      );
  };
  const name = `sunlit:${patch?.name ?? 'plain'}`;
  mat.customProgramCacheKey = () => name;
  mat.userData.sunlit = true;
  return mat;
}

/** A lit material whose own colour is broken into dabs, `scale` times finer than the ground's. */
export function brushedMaterial(
  params: THREE.MeshStandardMaterialParameters,
  scale = 1.3,
): THREE.MeshStandardMaterial {
  const s = scale.toFixed(2);
  return sunlit(new THREE.MeshStandardMaterial({ roughness: 1, ...params }), {
    name: `brushed-${s}`,
    color: `diffuseColor.rgb = brushed(diffuseColor.rgb, ${s} * (vLand.xz + 0.7 * vLand.y));`,
  });
}

/** Keeps the brushwork, the sky and the clouds at the settings, and drifts the cloud shade. */
export const paintedLight: View = {
  update: ({ dt, cfg }) => {
    applyBrushwork(cfg.look);
    applySky(cfg.look);
    cloudShade.update(dt, cfg.look);
  },
};
