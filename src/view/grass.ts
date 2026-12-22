import * as THREE from 'three';
import { bareGround, grows } from '../core/bareGround';
import type { Config } from '../core/config';
import { scatterGrass, tuftParams, type Tuft } from '../core/grass';
import { stretchesMoving } from '../core/pathStretches';
import type { Site } from '../core/site';
import { GRASS_GLSL } from './terrainMesh';
import type { Frame, View } from './view';

/** Blades in a tuft, and each blade's width at its foot, in a tuft of height 1. */
const BLADES = 5;
const BLADE_WIDTH = 0.18;

/**
 * One tuft of height 1 at the origin: `BLADES` thin blades round a small centre, of uneven height,
 * leaning out. Every normal points straight up, so the tufts take the light as the ground does.
 * `aTip` is 0 at a blade's foot and 1 at its tip, for the shade from foot to tip.
 */
export function tuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const tip: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const a = (b / BLADES) * Math.PI * 2 + (b % 2) * 0.4;
    const h = 0.7 + 0.3 * (((b * 7) % 5) / 4);
    const out = 0.35 + 0.15 * (b % 3);
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    // The foot straddles the tuft's centre a little, across the way the blade leans.
    const fx = -cz * BLADE_WIDTH * 0.5;
    const fz = cx * BLADE_WIDTH * 0.5;
    const r0 = 0.04;
    pos.push(cx * r0 + fx, 0, cz * r0 + fz, cx * r0 - fx, 0, cz * r0 - fz, cx * out, h, cz * out);
    tip.push(0, 0, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      Array.from({ length: pos.length }, (_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  return geo;
}

const VERT_DECL = /* glsl */ `
attribute float aTip;
attribute float aAlive;
attribute float aRank;
attribute float aShade;
uniform float uNear;
uniform float uFar;
uniform vec3 uGrassLow;
uniform vec3 uGrassHigh;
varying vec3 vTuftColor;
${GRASS_GLSL}
`;

/** As `grassFade` in src/core/grass.ts: the tufts of highest rank shrink away first with distance. */
const VERT_BEGIN = /* glsl */ `
#include <begin_vertex>
vec3 tuftBase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
float tuftDist = distance(tuftBase, cameraPosition);
float tuftShare = uFar <= uNear ? step(tuftDist, uNear) : clamp((uFar - tuftDist) / (uFar - uNear), 0.0, 1.0);
float tuftT = clamp((tuftShare - aRank * 0.9) / 0.1, 0.0, 1.0);
transformed *= aAlive * tuftT * tuftT * (3.0 - 2.0 * tuftT);
vTuftColor = grassColor(tuftBase.xz, tuftBase.y, uGrassLow, uGrassHigh) * (0.62 + 0.62 * aTip) * (1.0 + 0.24 * aShade);
`;

/**
 * The grass: tufts over the open land, from the seed and the settings, drawn as one instanced
 * mesh. Where the works change the ground the tufts there go, as the ground changes, and come back
 * when it is undone: which tufts grow is worked out afresh from the site (`bareGround`). Far from
 * the camera they thin out in the shader, so where they stand never depends on the camera.
 */
export class GrassField implements View {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh | null = null;
  private tufts: Tuft[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly uniforms = {
    uNear: { value: 0 },
    uFar: { value: 1 },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
  };
  /** The settings the tufts were scattered and sized with. */
  private scattered = { density: -1, slope: -1, size: -1 };
  /** What the bare ground was last worked out from. */
  private seen = { revision: -1, time: -Infinity, key: '' };
  private alive: THREE.InstancedBufferAttribute | null = null;

  constructor(
    private readonly site: Site,
    cfg: Config,
  ) {
    this.material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
        .replace('#include <begin_vertex>', VERT_BEGIN);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTuftColor;')
        .replace('#include <color_fragment>', 'diffuseColor.rgb = vTuftColor;');
    };
    this.update({ dt: 0, time: 0, gameTime: 0, cfg, contourAlpha: 0 });
  }

  /** How many tufts there are, growing or not. */
  get count(): number {
    return this.tufts.length;
  }

  /** How many tufts are growing now, not on bare ground. */
  get growing(): number {
    const a = this.alive?.array;
    if (!a) return 0;
    let n = 0;
    for (let i = 0; i < a.length; i++) n += a[i] as number;
    return n;
  }

  /** Each tuft, and whether it is growing now. */
  get state(): ReadonlyArray<{ tuft: Tuft; growing: boolean }> {
    const a = this.alive?.array;
    return this.tufts.map((tuft, i) => ({ tuft, growing: a?.[i] === 1 }));
  }

  update({ cfg, gameTime }: Frame): void {
    const n = cfg.nature;
    const s = this.scattered;
    if (n.grassDensity !== s.density || n.grassSlope !== s.slope) this.scatter(cfg);
    else if (n.grassSize !== s.size) this.place(cfg);
    if (this.needsBare(cfg, gameTime)) this.markBare(cfg, gameTime);
    const u = this.uniforms;
    u.uNear.value = n.grassNear;
    u.uFar.value = n.grassFar;
    u.uGrassLow.value.set(cfg.look.grassLow);
    u.uGrassHigh.value.set(cfg.look.grassHigh);
  }

  /** Grow the whole field again from the seed and the settings. */
  private scatter(cfg: Config): void {
    const { site } = this;
    this.mesh?.removeFromParent();
    this.mesh?.dispose();
    this.mesh?.geometry.dispose();
    this.tufts = scatterGrass(site.hm, site.map.seed, cfg.nature);
    const count = this.tufts.length;
    const geo = tuftGeometry();
    const attr = (values: number[]): THREE.InstancedBufferAttribute =>
      new THREE.InstancedBufferAttribute(new Float32Array(values), 1);
    geo.setAttribute('aRank', attr(this.tufts.map((t) => t.rank)));
    geo.setAttribute('aShade', attr(this.tufts.map((t) => tuftParams(t.seed).shade)));
    this.alive = attr(this.tufts.map(() => 1));
    this.alive.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlive', this.alive);
    this.mesh = new THREE.InstancedMesh(geo, this.material, Math.max(1, count));
    this.mesh.count = count;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.scattered.density = cfg.nature.grassDensity;
    this.scattered.slope = cfg.nature.grassSlope;
    this.place(cfg);
    this.seen.revision = -1;
  }

  /** Stand each tuft on the ground at its size, lean and turn. */
  private place(cfg: Config): void {
    const mesh = this.mesh;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const shear = new THREE.Matrix4();
    const scale = new THREE.Matrix4();
    this.tufts.forEach((t, i) => {
      const p = tuftParams(t.seed);
      const h = p.size * cfg.nature.grassSize;
      // The whole tuft leans a little one way, as grass does, turned with it.
      shear.makeShear(0, 0, p.lean * 0.5, 0, 0, 0);
      scale.makeScale(h * 0.9, h, h * 0.9);
      m.makeRotationY(p.angle)
        .setPosition(t.x, this.site.hm.groundAt(t.x, t.z), t.z)
        .multiply(shear)
        .multiply(scale);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scattered.size = cfg.nature.grassSize;
  }

  /**
   * True when the bare ground may have changed since it was last worked out: the site has changed,
   * a setting it depends on has, a wall or bridge has started to rise, or a re-route is being laid.
   */
  private needsBare(cfg: Config, time: number): boolean {
    const { site, seen } = this;
    const key = `${cfg.path.width}|${cfg.path.scarStrength}|${cfg.canal.wallRise}|${cfg.canal.width}`;
    if (site.revision !== seen.revision || key !== seen.key) return true;
    if (time === seen.time) return false;
    const started = (t0: number): boolean => t0 > seen.time && t0 <= time;
    if (site.walls.items.some((w) => started(w.t0))) return true;
    if (site.footpath.bridges.some((b) => started(b.t0))) return true;
    return stretchesMoving(site.footpath.stretches, seen.time, cfg.canal.wallRise);
  }

  private markBare(cfg: Config, time: number): void {
    const { site } = this;
    const bare = bareGround(site, cfg, time);
    const a = this.alive;
    if (a) {
      const arr = a.array as Float32Array;
      this.tufts.forEach((t, i) => {
        arr[i] = grows(site.hm, bare, t.x, t.z) ? 1 : 0;
      });
      a.needsUpdate = true;
    }
    this.seen = {
      revision: site.revision,
      time,
      key: `${cfg.path.width}|${cfg.path.scarStrength}|${cfg.canal.wallRise}|${cfg.canal.width}`,
    };
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.dispose();
    this.material.dispose();
    this.group.removeFromParent();
  }
}
