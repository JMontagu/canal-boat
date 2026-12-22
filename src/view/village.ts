import * as THREE from 'three';
import { DEFAULT_CONFIG } from '../core/config';
import type { House, Village } from '../core/mapgen';
import { treeParams } from '../core/nature';
import { mulberry32 } from '../core/noise';
import { getMaterials, type Materials } from './materials';
import { brushedMaterial, sunlit } from './sunlit';
import type { Frame, View } from './view';

/** Height of one storey. */
export const STOREY = 1.9;
const BASE = 0.25;

/** A box whose texture coordinates are in world units, so a pattern tiles at a steady size. */
function scaledBox(w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const dims: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  dims.forEach(([du, dv], face) => {
    for (let i = 0; i < 4; i++) {
      const k = face * 4 + i;
      uv.setXY(k, uv.getX(k) * du, uv.getY(k) * dv);
    }
  });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function put<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

/**
 * A gable roof with its ridge along local x. The two slopes and the two gable ends are separate
 * meshes, so the slopes can be tile or thatch and the ends plastered or stone.
 */
export function gableRoof(
  w: number,
  d: number,
  rise: number,
  slopeMat: THREE.Material,
  gableMat: THREE.Material,
): THREE.Group {
  const hx = w / 2 + 0.25;
  const hz = d / 2 + 0.3;
  const sl = Math.hypot(hz, rise);
  const A = [-hx, 0, -hz];
  const B = [hx, 0, -hz];
  const C = [hx, 0, hz];
  const D = [-hx, 0, hz];
  const R1 = [-hx, rise, 0];
  const R2 = [hx, rise, 0];
  const build = (tris: number[][][], uvs: number[][][]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs.flat(2), 2));
    g.computeVertexNormals();
    return g;
  };
  const slopes = build(
    [
      [D, C, R2],
      [D, R2, R1],
      [B, A, R1],
      [B, R1, R2],
    ] as number[][][],
    [
      [
        [0, 0],
        [2 * hx, 0],
        [2 * hx, sl],
      ],
      [
        [0, 0],
        [2 * hx, sl],
        [0, sl],
      ],
      [
        [0, 0],
        [2 * hx, 0],
        [2 * hx, sl],
      ],
      [
        [0, 0],
        [2 * hx, sl],
        [0, sl],
      ],
    ].map((t) => t.map((p) => [p[0] as number, p[1] as number])) as number[][][],
  );
  const gables = build(
    [
      [A, D, R1],
      [C, B, R2],
    ] as number[][][],
    [
      [
        [0, 0],
        [2 * hz, 0],
        [hz, rise],
      ],
      [
        [0, 0],
        [2 * hz, 0],
        [hz, rise],
      ],
    ] as number[][][],
  );
  const g = new THREE.Group();
  const s = new THREE.Mesh(slopes, slopeMat);
  const e = new THREE.Mesh(gables, gableMat);
  for (const m of [s, e]) {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** A small leaded window in a dark oak frame, on a wall facing local +z. */
function windowAt(m: Materials, x: number, y: number, z: number, w = 0.55, h = 0.6): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), m.darkTimber);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.glass);
  glass.position.z = 0.032;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.02), m.darkTimber);
  bar.position.z = 0.04;
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.02), m.darkTimber);
  bar2.position.z = 0.04;
  g.add(frame, glass, bar, bar2);
  g.position.set(x, y, z);
  return g;
}

/** A timber-framed house, with a jettied upper storey, a pitched roof and a brick chimney. */
export function buildHouse(h: House, level: number): THREE.Group {
  const m = getMaterials();
  const rand = mulberry32(h.seed);
  const g = new THREE.Group();
  g.position.set(h.x, level, h.z);
  g.rotation.y = h.yaw;
  const storeys = h.kind === 'cottage' ? 1 : h.kind === 'inn' ? 2 : rand() < 0.35 ? 1 : 2;
  const plinth = scaledBox(h.w + 0.2, BASE + 0.1, h.d + 0.2, m.stone);
  plinth.position.y = (BASE - 0.1) / 2;
  g.add(plinth);
  g.add(put(scaledBox(h.w, STOREY, h.d, m.plaster), 0, BASE + STOREY / 2, 0));
  let top = BASE + STOREY;
  if (storeys === 2) {
    // The upper storey overhangs the street on a jetty.
    g.add(
      put(
        scaledBox(h.w + 0.3, STOREY * 0.95, h.d + 0.45, m.plaster),
        0,
        top + STOREY * 0.475,
        0.12,
      ),
    );
    top += STOREY * 0.95;
  }
  const rise = (h.d / 2 + 0.3) * (h.kind === 'cottage' ? 1.25 : 1.1);
  const thatched = rand() < (h.kind === 'cottage' ? 0.75 : h.kind === 'inn' ? 0.1 : 0.35);
  const roof = gableRoof(h.w, h.d, rise, thatched ? m.thatch : m.tile, m.plaster);
  roof.position.y = top;
  g.add(roof);
  const chimneySide = rand() < 0.5 ? -1 : 1;
  const ch = scaledBox(0.55, rise + 0.9, 0.55, m.brick);
  ch.position.set(chimneySide * (h.w / 2 - 0.2), top + (rise + 0.9) / 2 - 0.15, -0.1);
  g.add(ch);
  const cap = scaledBox(0.7, 0.12, 0.7, m.stone);
  cap.position.set(ch.position.x, top + rise + 0.72, ch.position.z);
  g.add(cap);

  const front = h.d / 2;
  const doorX = (rand() - 0.5) * h.w * 0.3;
  g.add(
    put(
      new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.3, 0.1), m.darkTimber),
      doorX,
      BASE + 0.65,
      front + 0.04,
    ),
  );
  g.add(
    put(
      new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.18), m.darkTimber),
      doorX,
      BASE + 1.35,
      front + 0.08,
    ),
  );
  const winX = [-0.3, 0.3].map((k) => k * h.w).filter((x) => Math.abs(x - doorX) > 0.9);
  for (const x of winX) g.add(windowAt(m, x, BASE + 1.15, front + 0.03));
  if (storeys === 2) {
    const upper = top - STOREY * 0.475;
    for (const k of [-0.32, 0, 0.32]) g.add(windowAt(m, k * h.w, upper + 0.05, front + 0.35));
  }
  if (h.kind === 'inn') {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), m.iron);
    bracket.position.set(h.w / 2 - 0.5, BASE + 2.2, front + 0.55);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.45, 0.05),
      sunlit(new THREE.MeshStandardMaterial({ color: '#7a2b22', roughness: 0.9 })),
    );
    board.position.set(h.w / 2 - 0.7, BASE + 1.9, front + 0.55);
    g.add(bracket, board);
  }
  return g;
}

/** A small stone church with a square tower at the end facing the green. */
export function buildChurch(h: House, level: number): THREE.Group {
  const m = getMaterials();
  const g = new THREE.Group();
  g.position.set(h.x, level, h.z);
  g.rotation.y = h.yaw;
  const naveH = 3;
  g.add(put(scaledBox(h.w, naveH, h.d, m.stone), 0, naveH / 2, 0));
  const roof = gableRoof(h.d, h.w, 1.7, m.tile, m.stone);
  roof.rotation.y = Math.PI / 2;
  roof.position.y = naveH;
  g.add(roof);
  const tw = 2.2;
  const th = 5.4;
  const tz = h.d / 2 - tw / 2;
  g.add(put(scaledBox(tw, th, tw, m.stone), 0, th / 2, tz));
  const spire = new THREE.Mesh(new THREE.ConeGeometry(tw * 0.8, 1.9, 4), m.tile);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, th + 0.95, tz);
  spire.castShadow = true;
  g.add(spire);
  g.add(
    put(
      new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.1), m.darkTimber),
      0,
      0.78,
      h.d / 2 + 0.03,
    ),
  );
  for (const side of [-1, 1]) {
    for (const z of [-2.1, -0.7, 0.7]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.2), m.glass);
      w.position.set(side * (h.w / 2 + 0.02), 1.7, z);
      w.rotation.y = (side * Math.PI) / 2;
      g.add(w);
    }
  }
  for (const [x, z, ry] of [
    [0, tz + tw / 2 + 0.02, 0],
    [0, tz - tw / 2 - 0.02, Math.PI],
    [tw / 2 + 0.02, tz, Math.PI / 2],
    [-tw / 2 - 0.02, tz, -Math.PI / 2],
  ] as Array<[number, number, number]>) {
    const louvre = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1), m.glass);
    louvre.position.set(x, th - 0.9, z);
    louvre.rotation.y = ry;
    g.add(louvre);
  }
  return g;
}

/** A broad low-poly tree, built the same way as every tree on the map. */
export function buildTree(x: number, y: number, z: number, seed: number): THREE.Group {
  const m = getMaterials();
  const p = treeParams(seed);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.2, 6), m.trunk);
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(p.crown, 0),
    p.dark ? m.leafDark : m.leaf,
  );
  crown.position.y = 2.0;
  crown.scale.y = 0.85;
  crown.rotation.y = p.spin;
  crown.castShadow = true;
  const top = new THREE.Mesh(new THREE.IcosahedronGeometry(p.top, 0), p.dark ? m.leaf : m.leafDark);
  top.position.set(p.topDx, 2.9, p.topDz);
  top.castShadow = true;
  g.add(trunk, crown, top);
  g.scale.setScalar(p.scale);
  return g;
}

/** A stone well with a little tiled roof, for the middle of the green. */
export function buildWell(x: number, y: number, z: number): THREE.Group {
  const m = getMaterials();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.55, 8), m.stone);
  ring.position.y = 0.27;
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.46, 8), m.glass);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.56;
  g.add(ring, water);
  for (const s of [-1, 1])
    g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), m.darkTimber), s * 0.6, 1.0, 0));
  const roof = gableRoof(1.5, 1.1, 0.55, m.tile, m.plaster);
  roof.position.y = 1.7;
  g.add(roof);
  for (const o of g.children) o.traverse((c) => (c.castShadow = true));
  return g;
}

/** The worn path round the village green, in the village path's own earth. */
export class GreenPath implements View {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.MeshStandardMaterial;

  constructor(v: Village) {
    const geo = new THREE.RingGeometry(v.green + 0.9, v.green + 1.7, 48);
    geo.rotateX(-Math.PI / 2);
    this.material = brushedMaterial(
      {
        color: DEFAULT_CONFIG.look.pathColor,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      },
      1,
    );
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.set(v.center.x, v.level + 0.05, v.center.z);
    this.mesh.receiveShadow = true;
  }

  update({ cfg }: Frame): void {
    this.material.color.set(cfg.look.pathColor);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * The village: houses and a church around a green with a well, and a path round the green. The
 * trees round it belong to the map's tree field. The ground under it is flat, so buildings sit
 * straight on it.
 */
export function createVillage(v: Village, green = new GreenPath(v)): THREE.Group {
  const g = new THREE.Group();
  for (const h of v.houses) {
    g.add(h.kind === 'church' ? buildChurch(h, v.level) : buildHouse(h, v.level));
  }
  g.add(buildWell(v.well.x, v.level, v.well.z));
  g.add(green.mesh);
  return g;
}
