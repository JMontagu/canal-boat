import * as THREE from 'three';
import { bareGround, grows } from '../core/bareGround';
import type { Config } from '../core/config';
import { nearness, scatterGrass, tuftParams, tuftShows, type Tuft } from '../core/grass';
import { stretchesMoving } from '../core/pathStretches';
import type { Site } from '../core/site';
import type { Frame, View } from './view';

const fract = (v: number): number => v - Math.floor(v);
const hash21 = (x: number, y: number): number =>
  fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy) + (hash21(ix + 1, iy) - hash21(ix, iy)) * fx;
  const b = hash21(ix, iy + 1) + (hash21(ix + 1, iy + 1) - hash21(ix, iy + 1)) * fx;
  return a + (b - a) * fy;
}
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * A tuft's place in the terrain's grass colouring (`GRASS_GLSL`), worked out once per tuft rather
 * than per vertex per frame: `mix`, from the low green to the high, and `bright`, the noise that
 * breaks it up. The terrain's shader does the same sums in single precision, so the mottling
 * matches in kind, not exactly.
 */
export function grassTint(x: number, z: number, ground: number): { mix: number; bright: number } {
  const n1 = vnoise(x * 0.35, z * 0.35);
  const n2 = vnoise(x * 1.7, z * 1.7);
  const hN = Math.min(1, Math.max(0, (ground - 3) / 9));
  return { mix: smooth(0.1, 0.9, hN + 0.35 * (n1 - 0.5)), bright: 0.9 + 0.2 * n2 };
}

/**
 * Blades in a tuft, up close and beyond `grassNear`, where a tuft is a few pixels and two blades
 * read the same; and each blade's width at its foot, in a tuft of height 1.
 */
const BLADES = 5;
const FAR_BLADES = 2;
const BLADE_WIDTH = 0.18;

/**
 * One tuft of height 1 at the origin, as a flat list of triangles: `blades` thin blades round a
 * small centre, of uneven height, leaning out. Only a blade's tip is above the ground.
 */
export function tuftShape(blades = BLADES): number[] {
  const pos: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + (b % 2) * 0.4;
    const h = 0.7 + 0.3 * (((b * 7) % 5) / 4);
    const out = 0.35 + 0.15 * (b % 3);
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    // The foot straddles the tuft's centre a little, across the way the blade leans.
    const fx = -cz * BLADE_WIDTH * 0.5;
    const fz = cx * BLADE_WIDTH * 0.5;
    const r0 = 0.04;
    pos.push(cx * r0 + fx, 0, cz * r0 + fz, cx * r0 - fx, 0, cz * r0 - fz, cx * out, h, cz * out);
  }
  return pos;
}

const VERT_DECL = /* glsl */ `
attribute vec3 aBase;
attribute vec4 aTuft;
uniform float uNear;
uniform float uFar;
uniform float uSize;
uniform vec3 uGrassLow;
uniform vec3 uGrassHigh;
varying vec3 vTuftColor;
`;

/**
 * Each vertex is its tuft's foot (`aBase`) plus its own offset at the tuft's size (`position`),
 * scaled by `grassSize`. `aTuft` is the tuft's rank, colour mix, shade and whether it grows. As
 * `grassFade` in src/core/grass.ts, the tufts of highest rank shrink away first with distance.
 */
const VERT_BEGIN = /* glsl */ `
vec3 tuftBase = (modelMatrix * vec4(aBase, 1.0)).xyz;
float tuftDist = distance(tuftBase, cameraPosition);
float tuftShare = uFar <= uNear ? step(tuftDist, uNear) : clamp((uFar - tuftDist) / (uFar - uNear), 0.0, 1.0);
float tuftT = clamp((tuftShare - aTuft.x * 0.9) / 0.1, 0.0, 1.0);
vec3 transformed = aBase + position * uSize * aTuft.w * tuftT * tuftT * (3.0 - 2.0 * tuftT);
float tuftTip = step(0.001, position.y);
vTuftColor = mix(uGrassLow, uGrassHigh, aTuft.y) * (0.62 + 0.62 * tuftTip) * (1.0 + 0.24 * (aTuft.z * 2.0 - 1.0));
`;

/** The side of a square tile of tufts, drawn or skipped together. */
const TILE = 8;

/** One tile's tufts baked into a mesh: a tuft's vertices, then the next's, in order of rank. */
interface Baked {
  mesh: THREE.Mesh;
  /** Vertices per tuft. */
  per: number;
  tuft: THREE.BufferAttribute;
}

/** The tufts of one tile, in order of rank, so the first `count` are the ones that show. */
interface Tile {
  tufts: Tuft[];
  /** Whether each tuft grows now. */
  alive: Uint8Array;
  /** The tufts drawn whole, and as two blades beyond `grassNear`. */
  near: Baked;
  far: Baked;
  center: THREE.Vector3;
  radius: number;
}

/**
 * The grass: tufts over the open land, from the seed and the settings, baked into a mesh per tile.
 * Where the works change the ground the tufts there go, as the ground changes, and come back when
 * it is undone: which tufts grow is worked out afresh from the site (`bareGround`). Far from the
 * camera they thin out in the shader; given the camera (`Frame.eye`), a tile draws only the tufts
 * its distance still shows, as two blades beyond `grassNear`, and the renderer skips tiles off
 * screen. Where they stand never depends on the camera.
 */
export class GrassField implements View {
  readonly group = new THREE.Group();
  private tiles: Tile[] = [];
  private readonly material: THREE.MeshStandardMaterial;
  private readonly uniforms = {
    uNear: { value: 0 },
    uFar: { value: 1 },
    uSize: { value: 1 },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
  };
  /** The settings the tufts were scattered with. */
  private scattered = { density: -1, slope: -1 };
  /** What the bare ground was last worked out from. */
  private seen = { revision: -1, time: -Infinity, key: '' };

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
    return this.tiles.reduce((n, t) => n + t.tufts.length, 0);
  }

  /** How many tufts are drawn this frame. */
  get drawn(): number {
    let n = 0;
    for (const t of this.tiles) {
      for (const b of [t.near, t.far]) {
        if (b.mesh.visible) n += b.mesh.geometry.drawRange.count / b.per;
      }
    }
    return Math.round(n);
  }

  /** How many tufts are growing now, not on bare ground. */
  get growing(): number {
    let n = 0;
    for (const t of this.tiles) for (const v of t.alive) n += v;
    return n;
  }

  /** Each tuft, and whether it is growing now. */
  get state(): ReadonlyArray<{ tuft: Tuft; growing: boolean }> {
    return this.tiles.flatMap((t) =>
      t.tufts.map((tuft, i) => ({ tuft, growing: t.alive[i] === 1 })),
    );
  }

  update({ cfg, gameTime, eye }: Frame): void {
    const n = cfg.nature;
    const s = this.scattered;
    if (n.grassDensity !== s.density || n.grassSlope !== s.slope) this.scatter(cfg);
    if (this.needsBare(cfg, gameTime)) this.markBare(cfg, gameTime);
    const u = this.uniforms;
    u.uNear.value = n.grassNear;
    u.uFar.value = n.grassFar;
    u.uSize.value = n.grassSize;
    u.uGrassLow.value.set(cfg.look.grassLow);
    u.uGrassHigh.value.set(cfg.look.grassHigh);
    this.thin(n.grassNear, n.grassFar, eye);
  }

  /** Draw in each tile only the tufts that its nearest point to the camera still shows. */
  private thin(near: number, far: number, eye: Frame['eye']): void {
    for (const t of this.tiles) {
      let shown = t.tufts.length;
      let close = true;
      if (eye) {
        const d = Math.max(
          0,
          Math.hypot(eye.x - t.center.x, eye.y - t.center.y, eye.z - t.center.z) - t.radius,
        );
        const share = nearness(d, near, far);
        // Ranks are in order, so the tufts that show come first.
        let lo = 0;
        let hi = t.tufts.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (tuftShows((t.tufts[mid] as Tuft).rank, share)) lo = mid + 1;
          else hi = mid;
        }
        shown = lo;
        close = d < near;
      }
      for (const [b, on] of [
        [t.near, close],
        [t.far, !close],
      ] as const) {
        b.mesh.visible = on && shown > 0;
        b.mesh.geometry.setDrawRange(0, shown * b.per);
      }
    }
  }

  /** Grow the whole field again from the seed and the settings. */
  private scatter(cfg: Config): void {
    const { site } = this;
    this.disposeTiles();
    const byTile = new Map<string, Tuft[]>();
    for (const t of scatterGrass(site.hm, site.map.seed, cfg.nature)) {
      const k = `${Math.floor(t.x / TILE)},${Math.floor(t.z / TILE)}`;
      const list = byTile.get(k);
      if (list) list.push(t);
      else byTile.set(k, [t]);
    }
    const shapes = { near: tuftShape(BLADES), far: tuftShape(FAR_BLADES) };
    for (const [k, tufts] of byTile) {
      tufts.sort((a, b) => a.rank - b.rank);
      const [tx, tz] = k.split(',').map(Number) as [number, number];
      const heights = tufts.map((t) => site.hm.groundAt(t.x, t.z));
      const lo = Math.min(...heights);
      const hi = Math.max(...heights) + 1;
      const center = new THREE.Vector3((tx + 0.5) * TILE, (lo + hi) / 2, (tz + 0.5) * TILE);
      const radius = Math.hypot(TILE / 2, TILE / 2, (hi - lo) / 2) + 1;
      const near = this.bake(tufts, heights, shapes.near, center, radius);
      const far = this.bake(tufts, heights, shapes.far, center, radius);
      far.mesh.visible = false;
      this.tiles.push({
        tufts,
        alive: new Uint8Array(tufts.length).fill(1),
        near,
        far,
        center,
        radius,
      });
      this.group.add(near.mesh, far.mesh);
    }
    this.scattered = { density: cfg.nature.grassDensity, slope: cfg.nature.grassSlope };
    this.seen.revision = -1;
  }

  /** Bake a tile's tufts, each its own shape turned, leant and sized, into one mesh. */
  private bake(
    tufts: readonly Tuft[],
    heights: readonly number[],
    shape: readonly number[],
    center: THREE.Vector3,
    radius: number,
  ): Baked {
    const per = shape.length / 3;
    const n = tufts.length * per;
    const pos = new Float32Array(n * 3);
    const base = new Float32Array(n * 3);
    const tuft = new Uint8Array(n * 4);
    const normal = new Int8Array(n * 3);
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const shear = new THREE.Matrix4();
    const scale = new THREE.Matrix4();
    tufts.forEach((t, i) => {
      const p = tuftParams(t.seed);
      const tint = grassTint(t.x, t.z, heights[i] as number);
      // The terrain's brightness noise and the tuft's own shade, as one factor about 1.
      const shade = (tint.bright * (1 + 0.24 * p.shade) - 1) / 0.24;
      // The whole tuft leans a little one way, as grass does, turned with it.
      shear.makeShear(0, 0, p.lean * 0.5, 0, 0, 0);
      scale.makeScale(p.size * 0.9, p.size, p.size * 0.9);
      m.makeRotationY(p.angle).multiply(shear).multiply(scale);
      // Up, tipped the way the tuft leans, so a tuft takes the light about as the ground does.
      const lean = p.lean * 0.5;
      const len = Math.hypot(lean, 1);
      const nx = Math.round(((Math.cos(p.angle) * lean) / len) * 127);
      const ny = Math.round((1 / len) * 127);
      const nz = Math.round(((-Math.sin(p.angle) * lean) / len) * 127);
      for (let k = 0; k < per; k++) {
        const j = i * per + k;
        v.fromArray(shape, k * 3).applyMatrix4(m);
        v.toArray(pos, j * 3);
        base.set([t.x, heights[i] as number, t.z], j * 3);
        normal.set([nx, ny, nz], j * 3);
        tuft.set(
          [
            Math.round(t.rank * 255),
            Math.round(tint.mix * 255),
            Math.round(Math.min(1, Math.max(0, (shade + 1) / 2)) * 255),
            255,
          ],
          j * 4,
        );
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aBase', new THREE.BufferAttribute(base, 3));
    // Without normals the renderer would light each blade by its own face, dark on one side.
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
    const tuftAttr = new THREE.BufferAttribute(tuft, 4, true);
    tuftAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTuft', tuftAttr);
    // The renderer skips a tile off screen, by the tile's bounds rather than its vertices.
    geo.boundingSphere = new THREE.Sphere(center.clone(), radius);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return { mesh, per, tuft: tuftAttr };
  }

  /**
   * True when the bare ground may have changed since it was last worked out: the site has changed,
   * a setting it depends on has, a wall or bridge has started to rise, or a re-route is being laid.
   */
  private needsBare(cfg: Config, time: number): boolean {
    const { site, seen } = this;
    if (site.revision !== seen.revision || bareKey(cfg) !== seen.key) return true;
    if (time === seen.time) return false;
    const started = (t0: number): boolean => t0 > seen.time && t0 <= time;
    if (site.walls.items.some((w) => started(w.t0))) return true;
    if (site.footpath.bridges.some((b) => started(b.t0))) return true;
    return stretchesMoving(site.footpath.stretches, seen.time, cfg.canal.wallRise);
  }

  private markBare(cfg: Config, time: number): void {
    const { site } = this;
    const bare = bareGround(site, cfg, time);
    for (const tile of this.tiles) {
      let changed = false;
      tile.tufts.forEach((t, i) => {
        const v = grows(site.hm, bare, t.x, t.z) ? 1 : 0;
        if (tile.alive[i] === v) return;
        tile.alive[i] = v;
        changed = true;
        for (const b of [tile.near, tile.far]) {
          const arr = b.tuft.array as Uint8Array;
          for (let k = 0; k < b.per; k++) arr[(i * b.per + k) * 4 + 3] = v * 255;
        }
      });
      if (changed) {
        tile.near.tuft.needsUpdate = true;
        tile.far.tuft.needsUpdate = true;
      }
    }
    this.seen = { revision: site.revision, time, key: bareKey(cfg) };
  }

  private disposeTiles(): void {
    for (const t of this.tiles) {
      for (const b of [t.near, t.far]) {
        b.mesh.removeFromParent();
        b.mesh.geometry.dispose();
      }
    }
    this.tiles = [];
  }

  dispose(): void {
    this.disposeTiles();
    this.material.dispose();
    this.group.removeFromParent();
  }
}

/** The settings the bare ground depends on, besides the site. */
const bareKey = (cfg: Config): string =>
  `${cfg.path.width}|${cfg.path.scarStrength}|${cfg.canal.wallRise}|${cfg.canal.width}`;
