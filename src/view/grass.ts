import * as THREE from 'three';
import { bareGround, groundPoint } from '../core/bareGround';
import type { Config } from '../core/config';
import { nearness, scatterGrass, tuftParams, tuftShows, type Tuft } from '../core/grass';
import { stretchesMoving, takesOf } from '../core/pathStretches';
import type { Site } from '../core/site';
import { BRUSH_GLSL, dabAt, softAt } from './brushwork';
import { sunlit } from './sunlit';
import { GRASS_GLSL, GRASS_WANDER } from './terrainMesh';
import type { Frame, View } from './view';

/**
 * Blades in a tuft, up close and beyond `grassNear`, where a tuft is a few pixels and two blades
 * read the same; and each blade's width at its foot, in a tuft of height 1.
 */
const BLADES = 5;
const FAR_BLADES = 2;
const BLADE_WIDTH = 0.18;
/** Tufts of a lighter shade than this (from -0.5 to 0.5) catch the light at their tips. */
const CATCHES_LIGHT = 0.28;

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
attribute vec3 aDab;
uniform float uNear;
uniform float uFar;
uniform float uSize;
uniform vec3 uGrassLow;
uniform vec3 uGrassHigh;
varying vec3 vTuftColor;
${BRUSH_GLSL}${GRASS_GLSL}
`;

/**
 * Each vertex is its tuft's foot (`aBase`) plus its own offset at the tuft's size (`position`),
 * scaled by `grassSize`. `aTuft` is the tuft's rank, whether it catches the light, its shade and
 * whether it grows. `aDab` is the tone and warmth of the dab of ground it stands on, and the soft
 * noise there, so its colour is the ground's, only darker at the foot. As `grassFade` in
 * src/core/grass.ts, the tufts of highest rank shrink away first with distance.
 */
const VERT_BEGIN = /* glsl */ `
vec3 tuftBase = (modelMatrix * vec4(aBase, 1.0)).xyz;
float tuftDist = distance(tuftBase, cameraPosition);
float tuftShare = uFar <= uNear ? step(tuftDist, uNear) : clamp((uFar - tuftDist) / (uFar - uNear), 0.0, 1.0);
float tuftT = clamp((tuftShare - aTuft.x * 0.9) / 0.1, 0.0, 1.0);
vec3 transformed = aBase + position * uSize * aTuft.w * tuftT * tuftT * (3.0 - 2.0 * tuftT);
float tuftTip = step(0.001, position.y);
vec3 tuftGround = dabbed(grassColor(aDab.z + 0.5, aBase.y, uGrassLow, uGrassHigh), aDab.x, aDab.y);
vTuftColor = mix(tuftGround, uGrassHigh, 0.6 * aTuft.y * tuftTip)
  * mix(0.6 + 0.24 * aTuft.z, 1.04 + 0.3 * aTuft.z, tuftTip);
`;

/** The side of a square tile of tufts, drawn or skipped together. */
const TILE = 8;

/** One tile's tufts baked into a mesh: a tuft's vertices, then the next's, in order of rank. */
interface Baked {
  mesh: THREE.Mesh;
  /** Vertices per tuft. */
  per: number;
  tuft: THREE.BufferAttribute;
  dab: THREE.BufferAttribute;
}

/** The tufts of one tile, in order of rank, so the first `count` are the ones that show. */
interface Tile {
  key: string;
  tufts: Tuft[];
  /** The grid point each tuft stands on, or -1. */
  ground: Int32Array;
  /** Whether each tuft grows now. */
  alive: Uint8Array;
  /** The tufts drawn whole, and as two blades beyond `grassNear`. */
  near: Baked;
  far: Baked;
  bounds: THREE.Sphere;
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
  private readonly material: THREE.MeshLambertMaterial;
  private readonly uniforms = {
    uNear: { value: 0 },
    uFar: { value: 1 },
    uSize: { value: 1 },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
  };
  /** The settings the tufts were scattered with. */
  private scattered = { density: -1, slope: -1 };
  /** The brush size the tufts' dabs were read at. */
  private dabSize = -1;
  /** What the bare ground was last worked out from. */
  private seen = { revision: -1, time: -Infinity, key: '' };
  /** The bare ground the tufts were last marked by, or null when all are to be marked. */
  private bare: Uint8Array | null = null;

  constructor(
    private readonly site: Site,
    cfg: Config,
  ) {
    this.material = sunlit(new THREE.MeshLambertMaterial(), {
      name: 'grass',
      uniforms: this.uniforms,
      vertexDecl: VERT_DECL,
      vertexBegin: VERT_BEGIN,
      fragmentDecl: 'varying vec3 vTuftColor;',
      color: 'diffuseColor.rgb = vTuftColor;',
    });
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

  update({ cfg, gameTime, eye, sight }: Frame): void {
    const n = cfg.nature;
    const s = this.scattered;
    if (n.grassDensity !== s.density || n.grassSlope !== s.slope) this.scatter(cfg);
    if (cfg.look.brushSize !== this.dabSize) this.readDabs(cfg.look.brushSize);
    if (this.needsBare(cfg, gameTime)) this.markBare(cfg, gameTime);
    const u = this.uniforms;
    u.uNear.value = n.grassNear;
    u.uFar.value = n.grassFar;
    u.uSize.value = n.grassSize;
    u.uGrassLow.value.set(cfg.look.grassLow);
    u.uGrassHigh.value.set(cfg.look.grassHigh);
    this.thin(n.grassNear, n.grassFar, eye, sight);
  }

  /**
   * Draw in each tile only the tufts that its nearest point to the camera still shows, and nothing
   * of a tile off screen.
   */
  private thin(near: number, far: number, eye: Frame['eye'], sight: Frame['sight']): void {
    for (const t of this.tiles) {
      if (sight && !sight.intersectsSphere(t.bounds)) {
        t.near.mesh.visible = t.far.mesh.visible = false;
        continue;
      }
      let shown = t.tufts.length;
      let close = true;
      if (eye) {
        const { center, radius } = t.bounds;
        const d = Math.max(
          0,
          Math.hypot(eye.x - center.x, eye.y - center.y, eye.z - center.z) - radius,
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
      this.show(t.near, close, shown);
      this.show(t.far, !close, shown);
    }
  }

  private show(b: Baked, on: boolean, tufts: number): void {
    b.mesh.visible = on && tufts > 0;
    b.mesh.geometry.setDrawRange(0, tufts * b.per);
  }

  /** Grow the whole field again from the seed and the settings. */
  private scatter(cfg: Config): void {
    const { site } = this;
    this.disposeTiles();
    const byTile = new Map<string, Tuft[]>();
    for (const t of scatterGrass(site.hm, site.map.seed, cfg.nature)) {
      const k = tileKey(t.x, t.z);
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
        key: k,
        tufts,
        ground: Int32Array.from(tufts, (t) => groundPoint(site.hm, t.x, t.z)),
        alive: new Uint8Array(tufts.length).fill(1),
        near,
        far,
        bounds: new THREE.Sphere(center, radius),
      });
      this.group.add(near.mesh, far.mesh);
    }
    this.scattered = { density: cfg.nature.grassDensity, slope: cfg.nature.grassSlope };
    this.seen.revision = -1;
    this.bare = null;
    this.dabSize = -1;
  }

  /**
   * Read the dab of ground each tuft stands on. Once for each tuft here, not for each corner of
   * each blade in every frame in the shader.
   */
  private readDabs(brushSize: number): void {
    const byte = (v: number): number => Math.round(Math.min(1, Math.max(-1, v)) * 127);
    for (const { tufts, near, far } of this.tiles) {
      tufts.forEach((t, i) => {
        const { tone, warmth } = dabAt(t.x, t.z, brushSize);
        const soft = softAt(t.x / GRASS_WANDER, t.z / GRASS_WANDER) - 0.5;
        const dab = [byte(tone), byte(warmth), byte(soft)];
        for (const { per, dab: attr } of [near, far])
          for (let k = 0; k < per; k++) attr.array.set(dab, (i * per + k) * 3);
      });
      near.dab.needsUpdate = far.dab.needsUpdate = true;
    }
    this.dabSize = brushSize;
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
            p.shade > CATCHES_LIGHT ? 255 : 0,
            Math.round((p.shade + 0.5) * 255),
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
    const dab = new THREE.BufferAttribute(new Int8Array(n * 3), 3, true);
    geo.setAttribute('aDab', dab);
    // The renderer skips a tile off screen, by the tile's bounds rather than its vertices.
    geo.boundingSphere = new THREE.Sphere(center.clone(), radius);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    // A tile never moves, so its place need not be worked out again every frame.
    mesh.matrixAutoUpdate = false;
    return { mesh, per, tuft: tuftAttr, dab };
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
    if (site.walls.runs.some((run) => run.some((p) => started(site.walls.startOf(p.i)))))
      return true;
    if (site.footpath.bridges.some((b) => started(b.t0))) return true;
    return stretchesMoving(site.footpath.stretches, seen.time, takesOf(cfg));
  }

  private markBare(cfg: Config, time: number): void {
    const { site } = this;
    const bare = bareGround(site, cfg, time);
    this.seen = { revision: site.revision, time, key: bareKey(cfg) };
    // Only the tiles where the ground has changed since need looking at.
    const last = this.bare;
    this.bare = bare;
    const n = site.hm.n;
    const touched = last && touchedTiles(bare, last, n, (i) => site.hm.worldOf(i));
    for (const tile of this.tiles) {
      if (touched && !touched.has(tile.key)) continue;
      let changed = false;
      tile.ground.forEach((g, i) => {
        const v = g >= 0 && bare[g] === 0 ? 1 : 0;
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

/** The key of the tile that holds a point. */
const tileKey = (x: number, z: number): string => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

/**
 * The keys of the tiles with a tuft that may stand on a grid point where `now` and `last` differ:
 * a tuft stands on its nearest point, so it may be in the tile beside the point's own.
 */
function touchedTiles(
  now: Uint8Array,
  last: Uint8Array,
  n: number,
  worldOf: (i: number) => number,
): Set<string> {
  const out = new Set<string>();
  const half = (worldOf(1) - worldOf(0)) / 2 + 1e-6;
  for (let i = 0; i < now.length; i++) {
    if (now[i] === last[i]) continue;
    const x = worldOf(i % n);
    const z = worldOf(Math.floor(i / n));
    for (const dx of [-half, half])
      for (const dz of [-half, half]) out.add(tileKey(x + dx, z + dz));
  }
  return out;
}

/** The settings the bare ground depends on, besides the site. */
const bareKey = (cfg: Config): string =>
  `${cfg.path.width}|${cfg.path.scarStrength}|${cfg.canal.wallRise}|${cfg.bridge.buildTime}|${cfg.canal.width}`;
