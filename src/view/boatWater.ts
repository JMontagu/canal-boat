import * as THREE from 'three';
import type { BoatPose } from '../core/boatPose';
import type { Config } from '../core/config';
import type { Pt } from '../core/heightmap';
import { waterlineRows, type SternPoint } from '../core/wake';
import { BRUSH_GLSL, BRUSH_UNIFORMS } from './brushwork';
import { CLOUD_GLSL, cloudShade } from './cloudShade';

/** The band of shaded water round the hull. */
export const WATERLINE = {
  colour: '#0b0d07',
  /** How wide it is outside the hull. */
  width: 0.3,
  /** The hull at the water is this much of its widest, so the band starts there. */
  beam: 0.93,
} as const;

/** The two broken lines of foam from the stern, and the froth between them where they start. */
export const WAKE = {
  colour: '#cfccb2',
  /** The angle of each line off the stern's path, in degrees. */
  spread: 11,
  /** How far either side of the path the lines start. */
  start: 0.22,
  /** Half a line's width at the stern, and how much it grows per unit behind. */
  half: 0.11,
  widen: 0.012,
  /** The froth's half-width and how far back it reaches. */
  froth: 0.38,
  frothLength: 1.5,
  /** Size of the soft noise that breaks the foam up, in noise tiles per unit. */
  grain: 0.47,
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
  float patchy = smoothstep(0.38, 0.66, softNoise(vWorld.xz * ${WAKE.grain.toFixed(3)}))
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

/** Strips of quads in fixed buffers: rows of `across` vertices, joined to the row before. */
class Strips {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly alpha: THREE.BufferAttribute;
  private readonly index: THREE.BufferAttribute;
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
      for (const [p, a] of row) {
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
  private readonly band = new Strips('waterline', BAND_ROWS, this.bandMat);
  private readonly wake = new Strips('wake', WAKE_POINTS, this.wakeMat);

  constructor() {
    this.group.add(this.band.mesh, this.wake.mesh);
  }

  set({ pose, rudder, path, strength, alpha, water }: BoatOnWater, { boat }: Config): void {
    const y = water + LIFT;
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
    (this.wakeMat.uniforms.uOpacity as { value: number }).value = foam;
    this.wake.mesh.visible = foam > 0 && path.length > 1;
    if (this.wake.mesh.visible) this.lay(path.slice(0, WAKE_POINTS), boat.wakeLength, y);
  }

  dispose(): void {
    for (const { mesh } of [this.band, this.wake]) mesh.geometry.dispose();
    this.bandMat.dispose();
    this.wakeMat.dispose();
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
    /** Fading out toward the end of the wake. */
    const fade = (behind: number): number => smooth(1 - behind / left);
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
    this.wake.strip(
      path.map((p) =>
        across(p, 0, WAKE.froth, fade(p.behind) * smooth(1 - p.behind / WAKE.frothLength)),
      ),
      y,
    );
    this.wake.end();
  }
}
