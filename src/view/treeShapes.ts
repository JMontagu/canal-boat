import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import type { TreeKind } from '../core/treeKinds';
import { SOLID_UV } from './leafTexture';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const OUT = V(0, 0, 1);
const TURN = Math.PI * 2;
/** Successive leaf cards are this far round from each other, so they never line up. */
const GOLDEN = 2.39996;
/** About the middle of a crown, which its leaves face away from. */
const CROWN = V(0, 2.25, 0);

/** What a corner of the tree is given beside its place: how lit it is, and whether it is leaf. */
interface Look {
  normal: THREE.Vector3;
  uv: readonly [number, number];
  tone: number;
  leaf: 0 | 1;
}

interface ClumpOptions {
  /** How big its leaf cards are, as a multiple of its radius, and how much longer than wide. */
  card?: number;
  long?: number;
  /** Its cards hang down instead of lying every way. */
  hang?: boolean;
  /** It tops the tree, so nothing shows underneath. */
  top?: boolean;
}

/** Builds one tree as one mesh: limbs of bark, and clumps of leaf cards round solid cores. */
class TreeBuilder {
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly leaf: number[] = [];
  /** Limbs and cores, then each card in turn into two halves: one half is enough for a shadow. */
  private readonly solid: number[] = [];
  private readonly cards: [number[], number[]] = [[], []];
  private cardCount = 0;

  constructor(readonly rand: () => number) {}

  private add(
    into: number[],
    geo: THREE.BufferGeometry,
    m: THREE.Matrix4,
    look: (at: THREE.Vector3, normal: THREE.Vector3, u: number, v: number) => Look,
  ): void {
    const first = this.pos.length / 3;
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const turn = new THREE.Matrix3().getNormalMatrix(m);
    const at = V(0, 0, 0);
    const normal = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      at.fromBufferAttribute(p, i).applyMatrix4(m);
      normal.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
      const l = look(at, normal, uv.getX(i), uv.getY(i));
      this.pos.push(at.x, at.y, at.z);
      this.nrm.push(l.normal.x, l.normal.y, l.normal.z);
      this.uv.push(l.uv[0], l.uv[1]);
      this.leaf.push(l.tone, l.leaf);
    }
    for (let i = 0; i < (geo.index ?? p).count; i++)
      into.push(first + (geo.index ? geo.index.getX(i) : i));
    geo.dispose();
  }

  limb(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number): void {
    const along = to.clone().sub(from);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize());
    const middle = from.clone().add(to).multiplyScalar(0.5);
    this.add(
      this.solid,
      new THREE.CylinderGeometry(r1, r0, along.length(), 6, 1, true),
      new THREE.Matrix4().compose(middle, q, V(1, 1, 1)),
      (_at, normal) => ({ normal, uv: SOLID_UV, tone: 0.5, leaf: 0 }),
    );
  }

  private card(
    m: THREE.Matrix4,
    w: number,
    h: number,
    normal: (at: THREE.Vector3) => THREE.Vector3,
    tone: (v: number) => number,
  ): void {
    const half = this.cards[(this.cardCount++ % 2) as 0 | 1];
    this.add(half, new THREE.PlaneGeometry(w, h), m, (at, _n, u, v) => ({
      normal: normal(at),
      uv: [0.06 + u * 0.92, 0.06 + v * 0.92],
      tone: tone(v),
      leaf: 1,
    }));
  }

  clump(c: THREE.Vector3, radius: number, tall: number, cards: number, o: ClumpOptions = {}): void {
    const { rand } = this;
    const away = (at: THREE.Vector3): THREE.Vector3 => at.clone().sub(CROWN).normalize();
    const r = radius * 0.8;
    // The core is nearly all hidden by its leaves, so it is as plain as can be, but lit as round.
    this.add(
      this.solid,
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.Matrix4().compose(c, new THREE.Quaternion(), V(r, r * tall, r)),
      (at) => {
        const round = at.clone().sub(c).normalize();
        const tone = 0.12 + 0.3 * Math.max(0, round.y) + (0.1 * at.y) / 3.9;
        return { normal: round.lerp(away(at), 0.35).normalize(), uv: SOLID_UV, tone, leaf: 1 };
      },
    );
    for (let i = 0; i < cards; i++) {
      const y = 1 - (2 * (i + 0.5)) / cards;
      const a = i * GOLDEN + rand() * 0.8;
      const flat = Math.sqrt(1 - y * y);
      const d = V(Math.cos(a) * flat, y * 0.95 + 0.05, Math.sin(a) * flat).normalize();
      if (o.top && d.y < -0.55) continue;
      const size = radius * (o.card ?? 1.15) * (0.8 + rand() * 0.45);
      const at = c.clone().add(V(d.x * r, d.y * r * tall, d.z * r));
      const facing = o.hang
        ? V(d.x, 0.12, d.z)
        : d.clone().add(V((rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.9));
      const q = new THREE.Quaternion().setFromUnitVectors(OUT, facing.normalize());
      if (!o.hang) q.multiply(new THREE.Quaternion().setFromAxisAngle(OUT, rand() * TURN));
      const lit =
        0.42 + 0.38 * d.y + 0.16 * (c.y - CROWN.y) + (rand() - 0.5) * (o.hang ? 0.14 : 0.35);
      this.card(
        new THREE.Matrix4().compose(at, q, V(1, 1, 1)),
        size,
        size * (o.long ?? 1),
        (p) => p.clone().sub(c).normalize().lerp(away(p), 0.4).normalize(),
        // Hanging leaves darken toward their tips, so each trail runs into the next.
        (v) => Math.min(1, Math.max(0, lit + (o.hang ? 0.3 * (v - 0.6) : 0))),
      );
    }
  }

  /** One long trail of leaves, hanging from about `at`. */
  strand(at: THREE.Vector3, w: number, h: number): void {
    const { rand } = this;
    const d = V(at.x, 0, at.z).normalize();
    const facing = V(d.x + (rand() - 0.5) * 0.7, 0.18, d.z + (rand() - 0.5) * 0.7).normalize();
    const lit = 0.38 + 0.3 * rand() + 0.1 * (at.y - 1.6);
    this.card(
      new THREE.Matrix4().compose(
        at,
        new THREE.Quaternion().setFromUnitVectors(OUT, facing),
        V(1, 1, 1),
      ),
      w,
      h,
      (p) => V(d.x, 0.25 + 0.5 * (p.y - 1), d.z).normalize(),
      (v) => lit + 0.22 * (v - 0.6),
    );
  }

  /** A spray of leaves lying over the crown at `at`, trailing outward and down. */
  spray(at: THREE.Vector3, size: number): void {
    const { rand } = this;
    const a = Math.atan2(at.z, at.x) + (rand() - 0.5) * 0.7;
    const out = V(Math.cos(a), 0, Math.sin(a));
    const slope = 0.35 + 0.5 * Math.hypot(at.x, at.z);
    const down = out.clone().setY(-slope).normalize();
    const side = V(-out.z, 0, out.x);
    const face = side.clone().cross(down).negate();
    if (face.y < 0) face.negate();
    // The card's up is back toward the crown, so its leaves run outward.
    const m = new THREE.Matrix4().makeBasis(down.clone().negate().cross(face), down.negate(), face);
    m.setPosition(at);
    const lit = 0.62 + (rand() - 0.5) * 0.16;
    this.card(
      m,
      size * 0.8,
      size * 1.35,
      (p) => p.clone().sub(CROWN).normalize(),
      (v) => lit + 0.3 * (v - 0.6),
    );
  }

  /** The finished tree, one unit high with its foot at the origin. */
  finish(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 2));
    const [half, rest] = this.cards;
    g.setIndex([...this.solid, ...half, ...rest]);
    g.userData.shadowCount = this.solid.length + half.length;
    g.computeBoundingBox();
    const top = (g.boundingBox as THREE.Box3).max.y;
    // Positions only: the normals are chosen for the light, and an even scale leaves them be.
    (g.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(
      new THREE.Matrix4().makeScale(1 / top, 1 / top, 1 / top),
    );
    g.computeBoundingBox();
    return g;
  }
}

/** Broad and spreading, on a short trunk that forks low. */
function oak(b: TreeBuilder): void {
  const { rand } = b;
  const lean = (rand() - 0.5) * 0.6;
  const fork = V(lean, 1.1, (rand() - 0.5) * 0.4);
  b.limb(V(0, -0.1, 0), V(lean * 0.35, 0.45, 0), 0.24, 0.16);
  b.limb(V(lean * 0.35, 0.42, 0), fork.clone().add(V(0, 0.05, 0)), 0.165, 0.12);
  const boughs = 5 + Math.floor(rand() * 2);
  for (let i = 0; i < boughs; i++) {
    const a = (i / boughs) * TURN + rand() * 0.6;
    const reach = 0.85 + rand() * 0.4;
    const end = V(Math.cos(a) * reach + lean, 1.9 + rand() * 0.55, Math.sin(a) * reach);
    b.limb(fork.clone().add(V(0, -0.12, 0)), end, 0.105, 0.035);
    b.clump(end, 0.62 + rand() * 0.24, 0.78, 13);
  }
  const top = V(lean * 0.5 + (rand() - 0.5) * 0.4, 2.95, (rand() - 0.5) * 0.4);
  b.clump(top, 0.86, 0.86, 16, { top: true });
  b.clump(V(0.5 * (rand() - 0.5) + 0.35, 2.65, 0.3), 0.72, 0.8, 12);
  b.clump(V(-0.4, 2.6, -0.3 * rand()), 0.74, 0.8, 12);
}

/** Tall and narrow, leafy almost to the ground. */
function poplar(b: TreeBuilder): void {
  const { rand } = b;
  b.limb(V(0, -0.1, 0), V(0.03, 1.4, 0), 0.12, 0.07);
  const clumps = 8;
  for (let i = 0; i < clumps; i++) {
    const t = i / (clumps - 1);
    const radius =
      0.24 + 0.27 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.72)) - (t > 0.85 ? 0.1 : 0);
    const at = V((rand() - 0.5) * 0.14, 0.72 + t * 2.75, (rand() - 0.5) * 0.14);
    b.clump(at, radius, 1.35, 9, { card: 1.25, long: 1.35 });
  }
}

/** Soft and rounded, with long trails of leaves hanging near the ground. */
function willow(b: TreeBuilder): void {
  const { rand } = b;
  const fork = V(0.16, 1.05, 0.05);
  b.limb(V(-0.06, -0.1, 0), fork, 0.2, 0.14);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rand();
    b.limb(fork, V(Math.cos(a) * 0.7, 2.3, Math.sin(a) * 0.7), 0.09, 0.03);
  }
  b.clump(V(0.05, 2.95, 0), 0.88, 0.8, 22, { top: true, hang: true, long: 1.25, card: 0.95 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN + rand() * 0.6;
    const reach = 0.72 + rand() * 0.25;
    const at = V(Math.cos(a) * reach, 2.35 + rand() * 0.35, Math.sin(a) * reach);
    b.clump(at, 0.6 + rand() * 0.14, 0.95, 14, { hang: true, long: 1.4, card: 1 });
  }
  // Loose sprays over the top, which is what the player mostly sees.
  for (let i = 0; i < 26; i++) {
    const a = i * GOLDEN;
    const out = Math.sqrt((i + 0.5) / 26) * 1.15;
    b.spray(V(Math.cos(a) * out, 3.62 - 0.62 * out * out, Math.sin(a) * out), 0.8 + rand() * 0.4);
  }
  for (let i = 0; i < 70; i++) {
    const a = i * GOLDEN + rand() * 0.4;
    const reach = 0.75 + 0.62 * Math.sqrt(rand());
    const h = 1 + rand() * 0.95;
    const y = 2.45 - h * 0.42 + rand() * 0.3 - (reach - 0.75) * 0.5;
    b.strand(V(Math.cos(a) * reach, y, Math.sin(a) * reach), 0.5 + rand() * 0.35, h);
  }
}

const SHAPES: Record<TreeKind, (b: TreeBuilder) => void> = { oak, poplar, willow };

/** A tree of this kind, one unit high; `variant` picks its own clumps and lean. */
export function treeShape(kind: TreeKind, variant: number): THREE.BufferGeometry {
  const b = new TreeBuilder(mulberry32((variant + 1) * 977 + 13));
  SHAPES[kind](b);
  return b.finish();
}
