import * as THREE from 'three';
import type { Config } from '../core/config';
import { outerGrid, outerHeight, valleyFloor } from '../core/outerGround';
import { outerClumps } from '../core/outerLand';
import type { Heightmap } from '../core/heightmap';
import { groundMaterial } from './terrainMesh';
import { OuterHills } from './outerHills';
import { OuterWoods } from './outerWoods';
import type { Frame, View } from './view';

/**
 * The land beyond the map: the ground out to `look.outerRadius`, the woods on it, and the painted
 * hills beyond. It is built from the map's seed and the `look.outer*` settings, never stored in
 * the map, so a changed setting rebuilds only this, and nothing beyond the map can be picked or
 * dug. Each frame does only colour updates; the geometry is built again only when a setting that
 * shapes it changes.
 */
export class OuterLand implements View {
  readonly group = new THREE.Group();
  private ground: THREE.Mesh | null = null;
  private woods: OuterWoods | null = null;
  private hills: OuterHills | null = null;
  private key = '';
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

  constructor(
    private readonly hm: Heightmap,
    private readonly seed: number,
  ) {}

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
    this.woods?.update(frame);
    this.hills?.update(frame);
  }

  /** Build the land for these settings, if they differ from those it was last built for. */
  private build(cfg: Config): void {
    const { look } = cfg;
    const key = [
      this.seed,
      look.outerRadius,
      look.outerHorizon,
      look.outerLayers,
      look.outerHills,
      look.outerWoods,
      look.outerWoodsFrom,
      look.outerTreeScale,
      look.outerDetail,
      look.outerFall,
    ].join();
    if (key === this.key) return;
    this.key = key;
    this.builds++;
    this.clear();
    const grid = outerGrid(
      this.hm,
      look.outerRadius,
      look.outerDetail,
      look.outerWoodsFrom,
      look.outerFall,
    );
    const count = grid.positions.length / 3;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const ground = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = grid.positions[i * 3] as number;
      pos[i * 3 + 1] = grid.positions[i * 3 + 1] as number;
      pos[i * 3 + 2] = grid.positions[i * 3 + 2] as number;
      ground[i] = pos[i * 3 + 1] as number;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 1));
    // No path, heaped earth or canal beyond the map: the shader reads them as bare land.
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

    const clumps = outerClumps(this.seed, look.outerWoods, look.outerWoodsFrom, look.outerRadius);
    this.woods = new OuterWoods(clumps, look.outerTreeScale, (x, z) =>
      outerHeight(this.hm, x, z, valleyFloor(this.hm), look.outerFall),
    );
    this.hills = new OuterHills(this.seed);
    this.group.add(mesh, this.woods.group, this.hills.group);
  }

  /** Free the land built so far, ready for it to be built again. */
  private clear(): void {
    this.ground?.geometry.dispose();
    this.woods?.dispose();
    this.hills?.dispose();
    this.group.clear();
    this.ground = null;
    this.woods = null;
    this.hills = null;
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
