import * as THREE from 'three';
import type { Config } from '../core/config';
import type { Site } from '../core/site';
import { FLOWER_COLORS, flowerParams, flowerStage } from '../core/nature';
import { MARKED, markedState } from './paperCutouts';
import type { Frame, View } from './view';

const STEM = new THREE.Color('#5a8a3a');
const STEM_DEAD = new THREE.Color('#6e5a30');
const BLOOM_DEAD = new THREE.Color('#6b4a2a');
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UNMARKED: ReadonlySet<number> = new Set();

/**
 * Wildflowers, drawn as instanced stems and blooms. A flower in the way of a canal droops, turns
 * brown and shrinks away, and comes back if the canal is undone. A standing flower the survey
 * line would clear is hidden, as `PaperCutouts` draws it on paper instead, and comes back when the
 * line moves away.
 */
export class FlowerField implements View {
  readonly group = new THREE.Group();
  readonly stems: THREE.InstancedMesh;
  readonly blooms: THREE.InstancedMesh;
  private readonly info: Array<{
    pos: THREE.Vector3;
    size: number;
    bloomR: number;
    dir: THREE.Vector3;
    color: THREE.Color;
  }> = [];
  private readonly applied: Uint8Array;
  private readonly tmp = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly col = new THREE.Color();

  constructor(
    private readonly site: Site,
    private readonly marked: () => ReadonlySet<number> = () => UNMARKED,
  ) {
    const flowers = site.map.flowers;
    const n = flowers.length;
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.34, 4);
    stemGeo.translate(0, 0.17, 0);
    const bloomGeo = new THREE.IcosahedronGeometry(1, 0);
    const mat = (): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true });
    this.stems = new THREE.InstancedMesh(stemGeo, mat(), n);
    this.blooms = new THREE.InstancedMesh(bloomGeo, mat(), n);
    flowers.forEach((f, i) => {
      const { size, bloomR, angle: a, hue, light } = flowerParams(f.seed);
      const color = new THREE.Color(FLOWER_COLORS[f.color] ?? '#ffffff').offsetHSL(hue, 0, light);
      this.info.push({
        pos: new THREE.Vector3(f.x, site.hm.groundAt(f.x, f.z), f.z),
        size,
        bloomR,
        dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        color,
      });
      this.stems.setColorAt(i, STEM);
      this.blooms.setColorAt(i, color);
    });
    this.applied = new Uint8Array(n).fill(255);
    for (const m of [this.stems, this.blooms]) {
      m.frustumCulled = false;
      m.count = n;
      this.group.add(m);
    }
    this.draw(0, site.nature.settings);
  }

  private matrices(
    i: number,
    tilt: number,
    k: number,
    stemK: number,
    sink: number,
  ): [THREE.Matrix4, THREE.Matrix4] {
    const f = this.info[i] as (typeof this.info)[number];
    const axis = new THREE.Vector3(f.dir.z, 0, -f.dir.x);
    this.q.setFromAxisAngle(axis, tilt);
    const rotate = new THREE.Matrix4().makeRotationFromQuaternion(this.q);
    const stem = new THREE.Matrix4()
      .makeTranslation(f.pos.x, f.pos.y - sink, f.pos.z)
      .multiply(rotate)
      .multiply(this.tmp.makeScale(f.size * k, f.size * k * stemK, f.size * k));
    const bloom = new THREE.Matrix4()
      .makeTranslation(f.pos.x, f.pos.y - sink, f.pos.z)
      .multiply(rotate)
      .multiply(this.tmp.makeTranslation(0, 0.35 * f.size * stemK * k, 0))
      .multiply(
        this.tmp.makeScale(
          f.bloomR * f.size * k,
          f.bloomR * 0.8 * f.size * k,
          f.bloomR * f.size * k,
        ),
      );
    return [stem, bloom];
  }

  update({ gameTime, cfg }: Frame): void {
    this.draw(gameTime, cfg.nature);
  }

  private draw(time: number, nature: Config['nature']): void {
    const site = this.site;
    let changed = false;
    let recoloured = false;
    const marked = this.marked();
    for (let i = 0; i < this.info.length; i++) {
      const state = markedState(site.nature.flowerState[i] as number, i, marked);
      if (state === this.applied[i] && state !== 1) continue;
      changed = true;
      const f = this.info[i] as (typeof this.info)[number];
      if (state === 0) {
        const [s, b] = this.matrices(i, 0, 1, 1, 0);
        this.stems.setMatrixAt(i, s);
        this.blooms.setMatrixAt(i, b);
        this.stems.setColorAt(i, STEM);
        this.blooms.setColorAt(i, f.color);
        recoloured = true;
      } else if (state === 2 || state === MARKED) {
        this.stems.setMatrixAt(i, ZERO);
        this.blooms.setMatrixAt(i, ZERO);
      } else {
        const st = flowerStage(
          time - (site.nature.flowerT0[i] as number),
          Math.max(0.1, nature.wiltTime),
        );
        if (st.stage === 'gone') {
          this.stems.setMatrixAt(i, ZERO);
          this.blooms.setMatrixAt(i, ZERO);
        } else {
          const [s, b] = this.matrices(
            i,
            st.wilt * 1.15,
            1 - st.shrink,
            1 - 0.3 * st.wilt,
            st.shrink * 0.1,
          );
          this.stems.setMatrixAt(i, s);
          this.blooms.setMatrixAt(i, b);
          this.stems.setColorAt(i, this.col.copy(STEM).lerp(STEM_DEAD, st.brown));
          this.blooms.setColorAt(i, new THREE.Color().copy(f.color).lerp(BLOOM_DEAD, st.brown));
          recoloured = true;
        }
      }
      this.applied[i] = state;
    }
    if (changed) {
      this.stems.instanceMatrix.needsUpdate = true;
      this.blooms.instanceMatrix.needsUpdate = true;
    }
    if (recoloured) {
      if (this.stems.instanceColor) this.stems.instanceColor.needsUpdate = true;
      if (this.blooms.instanceColor) this.blooms.instanceColor.needsUpdate = true;
    }
  }

  /** How many flowers are standing, not being cleared and not gone. */
  get standing(): number {
    return this.site.nature.standingFlowers;
  }

  dispose(): void {
    for (const m of [this.stems, this.blooms]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.group.removeFromParent();
  }
}
