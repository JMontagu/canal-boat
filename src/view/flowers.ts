import * as THREE from 'three';
import { DEFAULT_CONFIG, type Config } from '../core/config';
import type { Site } from '../core/site';
import { flowerParams, flowerStage } from '../core/nature';
import { mulberry32 } from '../core/noise';
import { MARKED, markedState } from './paperCutouts';
import { brushedMaterial } from './sunlit';
import type { Frame, View } from './view';

/**
 * The blooms as painted, in the order of `FLOWER_COLORS`: the same hues, duller. Their paper
 * drawings keep `FLOWER_COLORS` itself.
 */
export const BLOOM_COLORS = ['#b05870', '#cfb058', '#e9e2d2', '#81779e', '#7d92ab', '#b8674a'];
/** A stem is this much darker than the grass it stands in. */
const STEM_SHADE = 0.6;
/** How much finer a bloom's dabs are than the ground's. */
const BLOOM_DABS = 26;
const STEM_DEAD = new THREE.Color('#6e5a30');
const BLOOM_DEAD = new THREE.Color('#6b4a2a');
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UNMARKED: ReadonlySet<number> = new Set();

/** A bloom about one unit across: a few rough touches of thick paint round a middle one. */
function bloomShape(): THREE.BufferGeometry {
  const rand = mulberry32(77);
  const pos: number[] = [];
  const nrm: number[] = [];
  const touches = 5;
  for (let k = 0; k < touches; k++) {
    const middle = k === touches - 1;
    const a = (k / (touches - 1)) * Math.PI * 2 + rand() * 0.9;
    const out = middle ? 0 : 0.35 + rand() * 0.4;
    const touch = new THREE.IcosahedronGeometry(0.46 + rand() * 0.3, 0);
    const p = touch.getAttribute('position') as THREE.BufferAttribute;
    // Lit as round, however plain it is: each corner's normal points out from the middle.
    const n = touch.getAttribute('normal') as THREE.BufferAttribute;
    const corner = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      corner.fromBufferAttribute(p, i).normalize();
      n.setXYZ(i, corner.x, corner.y, corner.z);
    }
    // Corners that meet move together, so the touch is rough but has no gaps.
    const rough = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
      const by = rough.get(key) ?? 0.72 + rand() * 0.5;
      rough.set(key, by);
      p.setXYZ(i, p.getX(i) * by, p.getY(i) * by, p.getZ(i) * by);
    }
    touch.scale(1 + rand() * 0.5, 0.5, 0.8);
    touch.rotateY(rand() * 6);
    touch.translate(Math.cos(a) * out, middle ? 0.22 : (rand() - 0.5) * 0.35, Math.sin(a) * out);
    pos.push(...p.array);
    // The rounded touch's own normals, so it looks daubed rather than cut.
    nrm.push(...touch.getAttribute('normal').array);
    touch.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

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
  private readonly stem = new THREE.Color();
  private grass = '';

  constructor(
    private readonly site: Site,
    private readonly marked: () => ReadonlySet<number> = () => UNMARKED,
  ) {
    const flowers = site.map.flowers;
    const n = flowers.length;
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.34, 4);
    stemGeo.translate(0, 0.17, 0);
    this.stems = new THREE.InstancedMesh(stemGeo, brushedMaterial({}), n);
    this.blooms = new THREE.InstancedMesh(bloomShape(), brushedMaterial({}, BLOOM_DABS), n);
    flowers.forEach((f, i) => {
      const { size, bloomR, angle: a, hue, light } = flowerParams(f.seed);
      const color = new THREE.Color(BLOOM_COLORS[f.color] ?? '#ffffff').offsetHSL(hue, 0, light);
      this.info.push({
        pos: new THREE.Vector3(f.x, site.hm.groundAt(f.x, f.z), f.z),
        size,
        bloomR,
        dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
        color,
      });
      this.stems.setColorAt(i, this.stem);
      this.blooms.setColorAt(i, color);
    });
    this.applied = new Uint8Array(n).fill(255);
    for (const m of [this.stems, this.blooms]) {
      m.frustumCulled = false;
      m.count = n;
      this.group.add(m);
    }
    this.colorStems(DEFAULT_CONFIG.look.grassLow);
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

  /** Match the stems to the low grass, redrawing them all when it changes. */
  private colorStems(grass: string): void {
    if (grass === this.grass) return;
    this.grass = grass;
    this.stem.set(grass).multiplyScalar(STEM_SHADE);
    this.applied.fill(255);
  }

  update({ gameTime, cfg }: Frame): void {
    this.colorStems(cfg.look.grassLow);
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
        this.stems.setColorAt(i, this.stem);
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
          this.stems.setColorAt(i, this.col.copy(this.stem).lerp(STEM_DEAD, st.brown));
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
