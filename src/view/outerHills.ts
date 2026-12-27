import * as THREE from 'three';
import type { Config } from '../core/config';
import { sunlit } from './sunlit';
import { layerRadius, outerHills as hillList, ridgeAt, type OuterHill } from '../core/outerLand';
import type { Frame, View } from './view';

/** Points round each painted layer: enough for the ridge to read as a curve. */
const SEGMENTS = 180;
/** How far below the ground each layer's card runs, so no gap shows at its foot. */
const FOOT = -4;

/**
 * The painted layers of hill and tree-line beyond the ground: flat cards set one behind
 * another round the map, each one ridge of soft blue-green. The far layers sit deeper in the
 * haze, which the scene's fog gives. Three draw calls in all, however many layers.
 */
export class OuterHills implements View {
  readonly group = new THREE.Group();
  private readonly layers: THREE.Mesh[] = [];
  private key = '';

  constructor(private readonly seed: number) {}

  /** Build the layers for these settings, or rebuild them if a setting that shapes them changed. */
  private build(look: Config['look']): void {
    const key = [
      this.seed,
      look.outerRadius,
      look.outerHorizon,
      look.outerLayers,
      look.outerHills,
    ].join();
    if (key === this.key) return;
    this.key = key;
    for (const m of this.layers) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.layers.length = 0;
    this.group.clear();
    const hills: OuterHill[] = hillList(this.seed, look.outerHills);
    const layers = Math.max(1, Math.floor(look.outerLayers));
    for (let k = 0; k < layers; k++) {
      const r = layerRadius(k, layers, look.outerRadius, look.outerHorizon);
      // Nearer layers stand lower: the hills rise to their full height only at the back.
      const scale = 0.6 + (0.4 * (k + 1)) / layers;
      const mesh = new THREE.Mesh(
        ridgeCard(r, hills, scale),
        sunlit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })),
      );
      mesh.frustumCulled = false;
      this.layers.push(mesh);
      this.group.add(mesh);
    }
  }

  update({ cfg }: Frame): void {
    const { look } = cfg;
    this.build(look);
    // Colours are read each frame, so a live change recolours the layers at once.
    const blue = new THREE.Color(look.leafDark).lerp(new THREE.Color(look.skyBlue), 0.35);
    const haze = new THREE.Color();
    const n = this.layers.length;
    this.layers.forEach((mesh, k) => {
      const t = n > 1 ? k / (n - 1) : 1;
      // Farther layers take more of the haze, the nearest keeps its own blue-green.
      haze.copy(blue).lerp(new THREE.Color(look.skyHorizon), 0.1 + 0.4 * t);
      (mesh.material as THREE.MeshLambertMaterial).color.copy(haze);
    });
  }

  dispose(): void {
    for (const m of this.layers) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}

/** One painted layer: a ring of vertical cards at radius `r`, topped by its ridge. */
function ridgeCard(r: number, hills: readonly OuterHill[], scale: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const top = ridgeAt(a, hills, scale);
    pos.push(x, FOOT, z, x, top, z);
    // Facing the map, so the light falls on the layer as on the land.
    nrm.push(-Math.cos(a), 0, -Math.sin(a), -Math.cos(a), 0, -Math.sin(a));
    if (i < SEGMENTS) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  return geo;
}
