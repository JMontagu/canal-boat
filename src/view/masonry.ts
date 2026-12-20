import * as THREE from 'three';
import { DEFAULT_CONFIG } from '../core/config';
import type { Pt } from '../core/heightmap';
import { getMaterials } from './materials';

export interface BankStyle {
  /** Half the canal's bed width. */
  halfWidth: number;
  /** Height of the flat ground the canal is cut into. */
  level: number;
  depth: number;
}

const WALL = new THREE.Color('#b3a891');
const COPING = new THREE.Color('#d4cab5');
const OUTER = new THREE.Color('#a89d88');

/**
 * Dressed stone lining for a straight run of canal: a vertical wall down each side with a flat
 * coping stone along the top, like the older canals of the 1700s. `skip` lists index ranges where
 * something else, such as a bridge, stands.
 */
export function createStoneBanks(
  samples: Pt[],
  style: BankStyle,
  skip: Array<[number, number]> = [],
): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const w0 = style.halfWidth + 0.2;
  const yb = style.level - style.depth;
  const yt = style.level + 0.12;
  const yc = style.level + 0.2;
  const lip = w0 - 0.06;
  const outer = w0 + 0.8;
  const yo = style.level - 0.1;

  const frame = (i: number): { p: Pt; nx: number; nz: number } => {
    const a = samples[Math.max(0, i - 1)] as Pt;
    const b = samples[Math.min(samples.length - 1, i + 1)] as Pt;
    let tx = b.x - a.x;
    let tz = b.z - a.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    return { p: samples[i] as Pt, nx: -tz, nz: tx };
  };
  const skipped = (i: number): boolean => skip.some(([a, b]) => i >= a && i < b);

  let u = 0;
  for (let i = 0; i < samples.length - 1; i++) {
    const f0 = frame(i);
    const f1 = frame(i + 1);
    const seg = Math.hypot(f1.p.x - f0.p.x, f1.p.z - f0.p.z);
    const u0 = u;
    u += seg;
    if (skipped(i)) continue;
    const tint = 0.94 + (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.12;
    for (const side of [1, -1]) {
      const at = (f: typeof f0, lateral: number, y: number): [number, number, number] => [
        f.p.x + f.nx * lateral * side,
        y,
        f.p.z + f.nz * lateral * side,
      ];
      const quad = (
        l0: number,
        y0: number,
        l1: number,
        y1: number,
        color: THREE.Color,
        v0: number,
        v1: number,
      ): void => {
        const a = at(f0, l0, y0);
        const b = at(f0, l1, y1);
        const c = at(f1, l0, y0);
        const d = at(f1, l1, y1);
        pos.push(...a, ...b, ...c, ...b, ...d, ...c);
        uv.push(u0, v0, u0, v1, u, v0, u0, v1, u, v1, u, v0);
        for (let k = 0; k < 6; k++) col.push(color.r * tint, color.g * tint, color.b * tint);
      };
      quad(w0, yb, w0, yt, WALL, yb, yt); // wall face
      quad(w0, yt, lip, yt, COPING, 0, 0.1); // underside lip, drawn flat so it reads as a ledge
      quad(lip, yt, lip, yc, COPING, yt, yc); // coping front
      quad(lip, yc, outer, yc, COPING, 0, outer - lip); // coping top
      quad(outer, yc, outer, yo, OUTER, yc, yo); // coping outer edge
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, getMaterials().bank);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** A bridge's size: from the canal's centre line to each abutment's end, and along the canal. */
export interface BridgeSize {
  halfSpan: number;
  length: number;
}

/** The default bridge: its span and width come from the `path` settings. */
export const BRIDGE = {
  halfSpan: DEFAULT_CONFIG.path.bridgeHalfSpan,
  length: DEFAULT_CONFIG.path.bridgeWidth,
  deck: 2.0,
};

/**
 * The arch's opening, in the bridge's own space (origin on the canal's centre line at water
 * level): straight sides from below the water up to `spring`, then a half-ellipse `rise` high.
 */
export const ARCH = { halfWidth: 1.9, spring: 0.3, rise: 1.2 };

/** Height of the arch's soffit above the water at `x` across the canal; -Infinity outside it. */
export function archHeightAt(x: number): number {
  const u = Math.abs(x) / ARCH.halfWidth;
  if (u >= 1) return -Infinity;
  return ARCH.spring + ARCH.rise * Math.sqrt(1 - u * u);
}

/**
 * A humpbacked stone arch bridge over the canal. The arch opens along the canal, so boats pass
 * under it. Origin is on the canal centreline at ground level, +z along the canal.
 */
export function createArchBridge(
  pos: Pt,
  dir: Pt,
  level: number,
  size: BridgeSize = BRIDGE,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const { halfSpan } = size;
  const { deck } = BRIDGE;
  shape.moveTo(-halfSpan, -1);
  const { halfWidth: aw, spring, rise } = ARCH;
  shape.lineTo(-aw, -1);
  shape.lineTo(-aw, spring);
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const a = Math.PI - (Math.PI * i) / steps;
    shape.lineTo(aw * Math.cos(a), spring + rise * Math.sin(a));
  }
  shape.lineTo(aw, -1);
  shape.lineTo(halfSpan, -1);
  shape.lineTo(halfSpan, 0);
  shape.lineTo(2.6, deck);
  shape.lineTo(-2.6, deck);
  shape.lineTo(-halfSpan, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: size.length, bevelEnabled: false });
  geo.translate(0, 0, -size.length / 2);
  const mesh = new THREE.Mesh(geo, getMaterials().stone);
  mesh.position.set(pos.x, level, pos.z);
  mesh.rotation.y = Math.atan2(dir.x, dir.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A cast-iron mooring bollard. */
export function createBollard(): THREE.Group {
  const mats = getMaterials();
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.5, 8), mats.iron);
  post.position.y = 0.25;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), mats.iron);
  cap.position.y = 0.55;
  post.castShadow = true;
  cap.castShadow = true;
  g.add(post, cap);
  return g;
}

/** A cast-iron lamp post with a lit lantern. */
export function createLampPost(): THREE.Group {
  const mats = getMaterials();
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.3, 8), mats.iron);
  post.position.y = 1.15;
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), mats.lamp);
  lantern.position.y = 2.45;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 4), mats.iron);
  roof.position.y = 2.72;
  roof.rotation.y = Math.PI / 4;
  post.castShadow = true;
  g.add(post, lantern, roof);
  return g;
}

/**
 * The stone quay at the dock: a raised stone wharf on the bank beside the canal's mouth, with
 * iron bollards and lamps. `side` picks the bank, +1 left of the canal's direction.
 */
export function createQuay(
  pos: Pt,
  dir: Pt,
  level: number,
  halfWidth: number,
  side: 1 | -1 = 1,
): THREE.Group {
  const mats = getMaterials();
  const g = new THREE.Group();
  g.position.set(pos.x, level, pos.z);
  g.rotation.y = Math.atan2(dir.x, dir.z);
  const edge = halfWidth + 1.05;
  const width = 3.0;
  const length = 7;
  const x0 = side * (edge + width / 2);
  g.add(box(width, 0.55, length, mats.stone, x0, 0.075, 0));
  g.add(box(width + 0.3, 0.12, length + 0.3, mats.stone, x0, 0.4, 0));
  for (const z of [-2.4, 0, 2.4]) {
    const b = createBollard();
    b.position.set(side * (edge + 0.35), 0.46, z);
    g.add(b);
  }
  for (const z of [-3, 3]) {
    const lamp = createLampPost();
    lamp.position.set(side * (edge + width - 0.3), 0.46, z);
    g.add(lamp);
  }
  // Timber fenders on the waterside, so boats rub on wood and not stone.
  for (const z of [-2.8, -0.9, 0.9, 2.8])
    g.add(box(0.2, 0.9, 0.2, mats.darkTimber, side * (edge - 0.1), -0.05, z));
  return g;
}
