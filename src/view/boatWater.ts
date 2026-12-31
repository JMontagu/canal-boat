import * as THREE from 'three';
import type { BoatPose } from '../core/boatPose';
import type { Config } from '../core/config';
import type { Pt } from '../core/heightmap';
import { bowRipple, waterlineRows, type BankPoint, type SternPoint } from '../core/wake';
import { BRUSH_GLSL, BRUSH_UNIFORMS } from './brushwork';
import { CLOUD_GLSL, cloudShade } from './cloudShade';
import { rippleMap } from './ripples';
import { SKY_UNIFORMS } from './sky';

/** The band of shaded water round the hull. */
export const WATERLINE = {
  colour: '#0b0d07',
  /** How wide it is outside the hull. */
  width: 0.3,
  /** The hull at the water is this much of its widest, so the band starts there. */
  beam: 0.93,
} as const;

/** Two thin, broken lines of foam, one from either side of the rudder. A slow boat makes little. */
export const WAKE = {
  colour: '#c4c3ab',
  /** The angle of each line off the stern's path, in degrees. */
  spread: 11,
  /** How far either side of the stern post the lines start. */
  start: 0.3,
  /** Half a line's width at the start, and how much it grows per unit behind. */
  half: 0.07,
  widen: 0.01,
  /** How far back the lines take to show fully. */
  rise: 0.25,
  /** Size of the soft noise that breaks the foam up, in noise tiles per unit. */
  grain: 0.47,
} as const;

/** The ripple off each side of the bow: a slow boat pushes only a little water. */
export const RIPPLE = {
  /** Half its width at its fullest. */
  half: 0.09,
  /** How much stronger it is drawn than the wake's lines, being so much shorter. */
  strength: 1.6,
  /** How much of the wake's foam breaks it up: little, as it is so short. */
  broken: 0.3,
} as const;

/** The water left behind, gently stirred: broad ripples, lighter and darker, moving slowly. */
export const STIR = {
  light: '#6f765a',
  dark: '#232819',
  /** How much wider than the wake's lines, to each side. */
  beyond: 0.3,
  /** Size of the soft noise that bends the ripples, in noise tiles per unit. */
  grain: 0.14,
  /** How fast the ripples move, in radians a second. */
  drift: 1.4,
  /** How much of the sky's colour the ripples' crests mirror, from 0 to 1. */
  sheen: 0.6,
  /** The sun's glints: their colour, strength, size in units, and the spacing they are sown at. */
  glint: '#ffe3a0',
  glintStrength: 1,
  glintSize: 0.12,
  glintSpacing: 0.36,
  /** How strongly it shows, as a multiple of the wake's strength. */
  strength: 0.65,
} as const;

/** The swells the wake sends to the banks. The water moves its own edges (`rippleMap`). */
export const BANK = {
  /** Seconds after the stern passes before they arrive, and to build once there. */
  wait: 0.8,
  rise: 1.2,
  /** How far round each point of the bank they disturb. */
  radius: 1.3,
  /** How strong, as a multiple of the wake's strength. */
  strength: 2.2,
} as const;

/** It lies this far above the water's surface. */
const LIFT = 0.006;
const BAND_ROWS = 64;
const WAKE_POINTS = 128;

const VERT = /* glsl */ `
attribute float aAlpha;
varying float vAlpha;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vAlpha = aAlpha;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uBreak;
varying float vAlpha;
varying vec3 vWorld;
${BRUSH_GLSL}
${CLOUD_GLSL}
#include <fog_pars_fragment>
void main() {
  // Broken by patches fixed to the water, so the foam never crawls.
  float patchy = smoothstep(0.42, 0.72, softNoise(vWorld.xz * ${WAKE.grain.toFixed(3)}))
    * (0.55 + 0.9 * softNoise(vWorld.zx * ${(WAKE.grain * 2.3).toFixed(3)} + 0.31));
  float a = vAlpha * uOpacity * mix(1.0, patchy, uBreak);
  vec3 col = uColor * (1.0 - 0.5 * (1.0 - sunThrough(vWorld.xz)));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const material = (colour: string, broken: number): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...BRUSH_UNIFORMS,
      ...cloudShade.uniforms,
      uColor: { value: new THREE.Color(colour) },
      uOpacity: { value: 0 },
      uBreak: { value: broken },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
  });

const STIR_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uDark;
uniform float uOpacity;
uniform float uTime;
uniform vec3 uGlint;
uniform vec3 uSkyBlue;
varying float vAlpha;
varying vec3 vWorld;
${BRUSH_GLSL}
${CLOUD_GLSL}
#include <fog_pars_fragment>
vec3 sown(vec2 cell) {
  return fract(sin(vec3(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)),
    dot(cell, vec2(419.2, 371.9)))) * 43758.5453);
}
// A few soft points of sun, each fixed to the water, that brighten and fade in their own time.
float glints(float t) {
  vec2 p = vWorld.xz / ${STIR.glintSpacing.toFixed(3)};
  vec3 r = sown(floor(p));
  // Drawn out across, as a glint on a ripple is.
  vec2 off = (fract(p) - 0.3 - 0.4 * r.xy) * ${STIR.glintSpacing.toFixed(3)};
  float d = length(off * vec2(0.6, 1.3));
  float lit = pow(max(sin(t * (1.2 + r.y) + r.z * 40.0), 0.0), 2.0);
  // Fainter once smaller than a pixel, so it never sparkles from far off.
  float px = length(fwidth(vWorld.xz));
  return step(0.3, r.z) * lit * (1.0 - smoothstep(0.3, 1.0, d / ${STIR.glintSize.toFixed(3)}))
    * min(1.0, ${STIR.glintSize.toFixed(3)} / max(px, 0.0001));
}
void main() {
  // Two trains of short waves crossing, bent by broad noise: they move, but lie where they are.
  float bend = softNoise(vWorld.xz * ${STIR.grain.toFixed(3)});
  float t = uTime * ${STIR.drift.toFixed(3)};
  float wave = 0.5 * (sin(dot(vWorld.xz, vec2(7.5, 4.0)) - t * 1.3 + bend * 16.0)
    + sin(dot(vWorld.xz, vec2(-3.5, 8.0)) - t + bend * 11.0));
  float sun = sunThrough(vWorld.xz);
  vec3 col = mix(uDark, uColor, smoothstep(-0.3, 0.3, wave));
  col = mix(col, uSkyBlue, ${STIR.sheen.toFixed(3)} * smoothstep(0.25, 0.85, wave));
  col *= 1.0 - 0.5 * (1.0 - sun);
  float a = vAlpha * uOpacity * smoothstep(0.15, 0.9, abs(wave));
  float glint = glints(uTime) * vAlpha * min(1.0, uOpacity * 3.0) * sun
    * ${STIR.glintStrength.toFixed(3)};
  gl_FragColor = vec4(mix(col, uGlint, glint / max(a + glint, 0.001)), min(1.0, a + glint));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const stirMaterial = (): THREE.ShaderMaterial => {
  const mat = material(STIR.light, 0);
  mat.fragmentShader = STIR_FRAG;
  Object.assign(mat.uniforms, {
    uDark: { value: new THREE.Color(STIR.dark) },
    uGlint: { value: new THREE.Color(STIR.glint) },
    uSkyBlue: SKY_UNIFORMS.uSkyBlue,
    uTime: { value: 0 },
  });
  return mat;
};

/** Strips of quads in fixed buffers: rows of `across` vertices, joined to the row before. */
class Strips {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly alpha: THREE.BufferAttribute;
  private readonly index: THREE.BufferAttribute;
  keep: (p: Pt) => Pt = (p) => p;
  private vertices = 0;
  private indices = 0;

  constructor(name: string, rows: number, mat: THREE.ShaderMaterial) {
    const most = rows * 9;
    this.pos = new THREE.BufferAttribute(new Float32Array(most * 3), 3);
    this.alpha = new THREE.BufferAttribute(new Float32Array(most), 1);
    this.index = new THREE.BufferAttribute(new Uint16Array(most * 6), 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.pos.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', this.alpha.setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(this.index.setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    // Drawn after the water, which writes no depth.
    this.mesh.renderOrder = 3;
  }

  begin(): void {
    this.vertices = 0;
    this.indices = 0;
  }

  /** A strip through `rows` cross-sections, each a list of points and how strongly they show. */
  strip(rows: ReadonlyArray<ReadonlyArray<[Pt, number]>>, y: number): void {
    rows.forEach((row, r) => {
      const first = this.vertices;
      for (const [at, a] of row) {
        const p = this.keep(at);
        this.pos.setXYZ(this.vertices, p.x, y, p.z);
        this.alpha.setX(this.vertices++, a);
      }
      if (r === 0) return;
      for (let k = 0; k + 1 < row.length; k++) {
        const c = first + k;
        const b = c - row.length;
        for (const i of [b, c, b + 1, b + 1, c, c + 1]) this.index.setX(this.indices++, i);
      }
    });
  }

  end(): void {
    this.mesh.geometry.setDrawRange(0, this.indices);
    for (const a of [this.pos, this.alpha, this.index]) a.needsUpdate = true;
  }
}

export interface BoatOnWater {
  pose: BoatPose;
  /** How far over the rudder is, as `LockRun.rudder` gives it. */
  rudder: number;
  /** The stern's path, newest first. */
  path: readonly SternPoint[];
  /** How much of the wake shows, from 0 while the boat is still to 1 under way. */
  strength: number;
  /** How much of the boat shows: the wake and band fade with it. */
  alpha: number;
  /** The height of the water's surface. */
  water: number;
  /** The canal the stern has passed lately, in order along it. */
  banks?: readonly BankPoint[];
  /** How much of the banks' swells shows, if not `alpha`: they outlast a boat that has gone. */
  swell?: number;
  /** Moves a point that has strayed off the water back on to it. */
  keep?: (p: Pt) => Pt;
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * What the boat does to the water: a band of shade round its hull, and its wake. It is only a look,
 * and is nothing to hover or click, so it stays outside the boat's own group.
 */
export class BoatWater {
  readonly group = new THREE.Group();
  private readonly bandMat = material(WATERLINE.colour, 0);
  private readonly wakeMat = material(WAKE.colour, 1);
  private readonly rippleMat = material(WAKE.colour, RIPPLE.broken);
  private readonly stirMat = stirMaterial();
  private readonly trail = new Strips('stirred', WAKE_POINTS, this.stirMat);
  private readonly band = new Strips('waterline', BAND_ROWS, this.bandMat);
  private readonly ripple = new Strips('ripple', BAND_ROWS, this.rippleMat);
  private readonly wake = new Strips('wake', WAKE_POINTS, this.wakeMat);

  constructor() {
    // The stirred water lies under the foam.
    this.trail.mesh.renderOrder = 2.5;
    this.group.add(this.band.mesh, this.trail.mesh, this.wake.mesh, this.ripple.mesh);
  }

  set(
    { pose, rudder, path, strength, alpha, water, banks = [], swell, keep }: BoatOnWater,
    { boat }: Config,
  ): void {
    for (const strips of [this.band, this.trail, this.wake, this.ripple])
      strips.keep = keep ?? ((p) => p);
    const y = water + LIFT;
    // Fading by their own age, these outlast the wake once the boat has stopped.
    this.lap(banks, boat.wakeLinger, boat.wake * (swell ?? alpha) * BANK.strength);
    const band = (this.bandMat.uniforms.uOpacity as { value: number }).value;
    const shade = boat.waterline * alpha;
    if (band !== shade) (this.bandMat.uniforms.uOpacity as { value: number }).value = shade;
    this.band.mesh.visible = shade > 0;
    if (this.band.mesh.visible) {
      this.band.begin();
      const rows = waterlineRows(
        pose,
        rudder,
        boat.length,
        boat.beam * WATERLINE.beam,
        WATERLINE.width,
      );
      this.band.strip(
        rows.map((row, r) => {
          const full = r === 0 || r === rows.length - 1 ? 0 : 1;
          return row.map((p, k): [Pt, number] => [p, k === 1 || k === 2 ? full : 0]);
        }),
        y,
      );
      this.band.end();
    }

    const foam = boat.wake * strength * alpha;
    (this.rippleMat.uniforms.uOpacity as { value: number }).value = Math.min(
      1,
      foam * RIPPLE.strength,
    );
    this.ripple.mesh.visible = foam > 0;
    if (this.ripple.mesh.visible) this.curl(pose, boat, y);
    (this.wakeMat.uniforms.uOpacity as { value: number }).value = foam;
    (this.stirMat.uniforms.uOpacity as { value: number }).value = Math.min(1, foam * STIR.strength);
    this.trail.mesh.visible = foam > 0 && path.length > 1;
    this.wake.mesh.visible = foam > 0 && path.length > 1;
    if (this.wake.mesh.visible) this.lay(path.slice(0, WAKE_POINTS), boat.wakeLength, y);
  }

  /** Let the stirred water move on to `time`. */
  stir(time: number): void {
    (this.stirMat.uniforms.uTime as { value: number }).value = time;
  }

  dispose(): void {
    for (const { mesh } of [this.band, this.trail, this.wake, this.ripple]) mesh.geometry.dispose();
    this.bandMat.dispose();
    this.wakeMat.dispose();
    this.rippleMat.dispose();
    this.stirMat.dispose();
  }

  /** The bow ripple: it rises just off the stem and dies away down the hull. */
  private curl(pose: BoatPose, { length, beam }: Config['boat'], y: number): void {
    this.ripple.begin();
    for (const sign of [-1, 1] as const)
      this.ripple.strip(
        bowRipple(pose, length, beam, sign).map(({ pt, side, behind }) => {
          const a = smooth(behind / 0.2) * smooth(1 - behind);
          return [-RIPPLE.half, 0, RIPPLE.half].map((h): [Pt, number] => [
            { x: pt.x + side.x * h, z: pt.z + side.z * h },
            h === 0 ? a : 0,
          ]);
        }),
        y,
      );
    this.ripple.end();
  }

  /**
   * Set swells going at both banks of the water the boat has passed: they arrive, lap for a while
   * and settle. The caller clears the map first.
   */
  private lap(points: readonly BankPoint[], linger: number, strength: number): void {
    const lasts = Math.max(BANK.wait + 0.1, linger);
    for (const { pt, side, half, age } of points) {
      const s =
        strength * smooth((age - BANK.wait) / BANK.rise) * smooth((lasts - age) / (lasts * 0.6));
      for (const off of [half, -half])
        rippleMap.stamp(pt.x + side.x * off, pt.z + side.z * off, BANK.radius, s);
    }
  }

  private lay(path: readonly SternPoint[], length: number, y: number): void {
    const tan = Math.tan((WAKE.spread * Math.PI) / 180);
    /** A soft-edged line `half` wide either side, `off` from the path, showing `a` in the middle. */
    const across = (
      { pt, side }: SternPoint,
      off: number,
      half: number,
      a: number,
    ): Array<[Pt, number]> =>
      [-half, 0, half].map((h): [Pt, number] => [
        { x: pt.x + side.x * (off + h), z: pt.z + side.z * (off + h) },
        h === 0 ? a : 0,
      ]);
    const left = Math.max(0.1, length);
    /** Rising from nothing at the start and fading out toward the end of the wake. */
    const fade = (behind: number): number => smooth(behind / WAKE.rise) * smooth(1 - behind / left);
    this.wake.begin();
    for (const sign of [-1, 1])
      this.wake.strip(
        path.map((p) =>
          across(
            p,
            sign * (WAKE.start + p.behind * tan),
            WAKE.half + p.behind * WAKE.widen,
            fade(p.behind),
          ),
        ),
        y,
      );
    this.wake.end();

    this.trail.begin();
    this.trail.strip(
      path.map((p) => {
        const half = WAKE.start + p.behind * tan + STIR.beyond;
        const a = fade(p.behind);
        return [-1, -0.5, 0, 0.5, 1].map((k): [Pt, number] => [
          { x: p.pt.x + p.side.x * k * half, z: p.pt.z + p.side.z * k * half },
          Math.abs(k) === 1 ? 0 : a,
        ]);
      }),
      y,
    );
    this.trail.end();
  }
}
