import * as THREE from 'three';
import type { Config } from '../core/config';
import type { MapData } from '../core/mapgen';
import { outerChannels, channelWeight, type OuterChannel } from '../core/outerCanals';
import { outerGrid, outerHeight, valleyFloor } from '../core/outerGround';
import { outerClumps } from '../core/outerLand';
import { groundMaterial } from './terrainMesh';
import { OuterHills } from './outerHills';
import { OuterWoods } from './outerWoods';
import type { Frame, View } from './view';

/** How far from the map's edge the bank of a channel is cut, in units, where it is at its full. */
const RAMP = 12;

/**
 * The land beyond the map: the ground out to `look.outerRadius`, the woods on it, the painted hills
 * beyond, and the two canals as they run on past the edge. It is built from the map's own ground
 * and the `look.*` and `canal.*` settings, never stored in the map, so a changed setting rebuilds
 * only this, and nothing beyond the map can be picked, dug or filled. Each frame does only colour
 * and visibility updates; the geometry is built again only when a setting that shapes it changes.
 */
export class OuterLand implements View {
  readonly group = new THREE.Group();
  private ground: THREE.Mesh | null = null;
  private woods: OuterWoods | null = null;
  private hills: OuterHills | null = null;
  private feederWater: THREE.Mesh | null = null;
  private outflowWater: THREE.Mesh | null = null;
  private key = '';
  /** Whether the outflow canal is joined to the dock: only then does it hold water. */
  private joined = false;
  /** How many times the land has been built: a test that a plain frame builds nothing. */
  builds = 0;
  private readonly uniforms = {
    uInterval: { value: 0.5 },
    uContourAlpha: { value: 0 },
    uInk: { value: new THREE.Color('#3d3a33') },
    uGrassLow: { value: new THREE.Color() },
    uGrassHigh: { value: new THREE.Color() },
    uSoil: { value: new THREE.Color() },
    uPath: { value: new THREE.Color() },
  };

  constructor(private readonly map: MapData) {}

  /** Say whether the outflow canal is joined to the dock: its water shows only then. */
  setJoined(joined: boolean): void {
    this.joined = joined;
    if (this.outflowWater) this.outflowWater.visible = joined;
  }

  update(frame: Frame): void {
    const { cfg, contourAlpha } = frame;
    this.build(cfg);
    const { look, contours } = cfg;
    const u = this.uniforms;
    u.uInterval.value = contours.interval;
    u.uContourAlpha.value = contourAlpha * contours.opacity;
    u.uGrassLow.value.set(look.grassLow);
    u.uGrassHigh.value.set(look.grassHigh);
    u.uSoil.value.set(look.soil);
    u.uPath.value.set(look.pathColor);
    for (const w of [this.feederWater, this.outflowWater]) {
      const m = w?.material as THREE.MeshBasicMaterial | undefined;
      if (!m) continue;
      m.color.set(look.waterColor);
      m.opacity = look.waterOpacity;
    }
    this.woods?.update(frame);
    this.hills?.update(frame);
  }

  /** Build the land for these settings, if they differ from those it was last built for. */
  private build(cfg: Config): void {
    const { look, canal } = cfg;
    const { map } = this;
    const hm = map.hm;
    const key = [
      map.seed,
      look.outerRadius,
      look.outerHorizon,
      look.outerLayers,
      look.outerHills,
      look.outerWoods,
      look.outerWoodsFrom,
      look.outerTreeScale,
      look.outerDetail,
      look.outerFall,
      canal.width,
      canal.depth,
    ].join();
    if (key === this.key) return;
    this.key = key;
    this.builds++;
    this.clear();

    const channels = outerChannels(map);
    const halfWidth = canal.width / 2;
    const bed = map.H - canal.depth;
    const carve = (x: number, z: number, h: number): number => {
      const p = { x, z };
      let out = h;
      for (const ch of [channels.feeder, channels.outflow]) {
        const w = channelWeight(p, ch, halfWidth, 2 * halfWidth, RAMP);
        out += (Math.min(out, bed) - out) * w;
      }
      return out;
    };
    const floor = valleyFloor(hm);
    const grid = outerGrid(
      hm,
      look.outerRadius,
      look.outerDetail,
      look.outerWoodsFrom,
      look.outerFall,
      carve,
    );
    const count = grid.positions.length / 3;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(grid.positions);
    const ground = new Float32Array(count);
    for (let i = 0; i < count; i++) ground[i] = pos[i * 3 + 1] as number;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
    // No path, heaped earth beyond the map: the shader reads them as bare land.
    geo.setAttribute('aPath', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    geo.setAttribute('aHeaped', new THREE.BufferAttribute(new Float32Array(count), 1));
    geo.setAttribute('aChannel', new THREE.BufferAttribute(new Float32Array(count), 1));
    geo.setIndex(new THREE.BufferAttribute(grid.indices, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, groundMaterial(this.uniforms));
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    this.ground = mesh;

    const clumps = outerClumps(map.seed, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
    this.woods = new OuterWoods(clumps, look.outerTreeScale, (x, z) =>
      outerHeight(hm, x, z, floor, look.outerFall),
    );
    this.hills = new OuterHills(map.seed);
    this.feederWater = waterStrip(channels.feeder, halfWidth, map.H, look.outerRadius);
    this.outflowWater = waterStrip(channels.outflow, halfWidth, map.H, look.outerRadius);
    this.outflowWater.visible = this.joined;
    this.group.add(mesh, this.woods.group, this.hills.group, this.feederWater, this.outflowWater);
  }

  /** Free the land built so far, ready for it to be built again. */
  private clear(): void {
    this.ground?.geometry.dispose();
    this.woods?.dispose();
    this.hills?.dispose();
    for (const w of [this.feederWater, this.outflowWater]) {
      w?.geometry.dispose();
      (w?.material as THREE.Material | undefined)?.dispose();
    }
    this.group.clear();
    this.ground = null;
    this.woods = null;
    this.hills = null;
    this.feederWater = null;
    this.outflowWater = null;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}

/** A strip of still water on one canal beyond the map, from its start out to `reach` from the centre. */
function waterStrip(ch: OuterChannel, halfWidth: number, level: number, reach: number): THREE.Mesh {
  const startD = Math.hypot(ch.start.x, ch.start.z);
  const len = Math.max(1, reach - startD);
  const side = { x: -ch.dir.z, z: ch.dir.x };
  const e = ch.start;
  const far = { x: e.x + ch.dir.x * len, z: e.z + ch.dir.z * len };
  const pos = new Float32Array([
    e.x + side.x * halfWidth,
    level,
    e.z + side.z * halfWidth,
    e.x - side.x * halfWidth,
    level,
    e.z - side.z * halfWidth,
    far.x + side.x * halfWidth,
    level,
    far.z + side.z * halfWidth,
    far.x - side.x * halfWidth,
    level,
    far.z - side.z * halfWidth,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
