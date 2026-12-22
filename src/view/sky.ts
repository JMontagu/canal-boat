import * as THREE from 'three';
import type { Config } from '../core/config';
import { BRUSH_GLSL, BRUSH_UNIFORMS } from './brushwork';
import { sunDirection } from './lighting';

/** Shared by the sky and by the water that reflects it. */
export const SKY_UNIFORMS = {
  uSkyBlue: { value: new THREE.Color() },
  uSkyCloud: { value: new THREE.Color() },
  uSkyHorizon: { value: new THREE.Color() },
  uSkyShade: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
};

/** Paint the sky in the look settings' colours, brightest toward their sun. */
export function applySky(look: Config['look']): void {
  const u = SKY_UNIFORMS;
  u.uSkyBlue.value.set(look.skyBlue);
  u.uSkyCloud.value.set(look.skyCloud);
  u.uSkyHorizon.value.set(look.skyHorizon);
  u.uSkyShade.value.set(look.shadowTint);
  sunDirection(look, u.uSunDir.value);
}

/**
 * `paintedSky(dir, detail)`: the sky in a direction. Cream cloud with grey undersides over soft
 * blue, one heavier bank of slate away from the sun, all fading down into the horizon's haze.
 * `detail` is how much brushwork shows, less for a reflection. It never moves. Needs `BRUSH_GLSL`.
 */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyBlue;
uniform vec3 uSkyCloud;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyShade;
uniform vec3 uSunDir;
// Each finer layer is turned from the last, so their grids never line up into a straight edge.
const mat2 SKY_TURN = mat2(0.80, 0.60, -0.60, 0.80);
float cloudAt(vec2 p) {
  vec2 q = SKY_TURN * p;
  return softNoise(p * 0.085 + vec2(0.13, 0.4)) * 0.62 + softNoise(q * 0.23 + 0.2) * 0.26
    + softNoise(SKY_TURN * q * 0.7) * 0.12;
}
vec3 paintedSky(vec3 dir, float detail) {
  float strokes = detail * min(1.0, uBrushStrength);
  vec2 p = dir.xz / (max(dir.y, 0.0) + 0.30) * 1.25;
  p += strokes * ((texture2D(uBrush, p * 0.30).rg - 0.5) * 0.16
    + (texture2D(uBrush, p * 0.75).rg - 0.5) * 0.06);
  float dab = strokes * (texture2D(uBrush, p * 0.42).r - 0.5);
  float cloud = cloudAt(p);
  vec2 toSun = normalize(uSunDir.xz + 0.001) * 0.30;
  float lit = clamp((cloud - cloudAt(p + toSun)) * 2.8 + 0.5 + dab * 0.32, 0.0, 1.0);
  float sun = max(dot(dir, uSunDir), 0.0);
  float storm = smoothstep(0.40, 0.60, softNoise(p * 0.045 + vec2(0.62, 0.08)) + 0.12 * dab)
    * (1.0 - 0.75 * sun * sun);
  float cover = smoothstep(0.41, 0.54, cloud + 0.05 * dab + 0.05 * storm);
  vec3 blue = mix(uSkyHorizon, uSkyBlue, smoothstep(0.02, 0.5, dir.y)) * (1.0 + 0.12 * dab);
  vec3 grey = mix(uSkyShade * vec3(0.80, 0.75, 0.66), uSkyCloud * vec3(0.66, 0.64, 0.62), 0.45);
  grey = mix(grey, uSkyShade * vec3(0.47, 0.425, 0.35), storm * 0.92);
  vec3 bright = mix(uSkyCloud * 0.93, min(uSkyCloud * 1.09, 1.0), smoothstep(0.6, 0.95, lit));
  float core = smoothstep(0.50, 0.72, cloud);
  vec3 col = mix(grey, bright, smoothstep(0.20, 0.70, lit - core * (0.28 + 0.30 * storm) + 0.07));
  col = mix(blue, col * (1.0 + 0.07 * dab), cover * 0.96);
  col = mix(uSkyHorizon, col, smoothstep(0.0, 0.13, dir.y + 0.03 * dab));
  return col + vec3(1.0, 0.88, 0.62) * pow(sun, 6.0) * 0.16 * smoothstep(0.0, 0.13, dir.y);
}
`;

/**
 * The painted sky, a dome that follows the camera. Its foot is the plain horizon colour, which the
 * haze over the land uses too, so the two meet.
 */
export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { ...BRUSH_UNIFORMS, ...SKY_UNIFORMS },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${BRUSH_GLSL}
      ${SKY_GLSL}
      void main() {
        gl_FragColor = vec4(paintedSky(normalize(vDir), 1.0), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  // After the land, so only the sky that shows is painted; it is far beyond everything else.
  sky.renderOrder = 10;
  sky.frustumCulled = false;
  return sky;
}
