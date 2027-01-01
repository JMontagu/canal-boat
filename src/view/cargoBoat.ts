import * as THREE from 'three';
import { DEFAULT_CONFIG, type Config } from '../core/config';
import type { Pt } from '../core/heightmap';
import { sunlit } from './sunlit';

/**
 * A horse-drawn cargo boat of the 1790s: a long tarred hull with full, rounded ends, an open hold
 * with a canvas cloth on hoops, barrels and sacks, a small plank cabin with a stovepipe, a big
 * wooden rudder with a curved tiller, and the short towing mast. Nobody is aboard. The rudder and
 * tiller swing together about the stern post (`setRudder`). Its only paint is a red oxide rim on
 * the cabin roof and an ochre band on the tiller.
 *
 * It is built once at `LENGTH` by `BEAM` and scaled to the settings, so a live change reshapes it
 * without rebuilding (and the hover shimmer's shells follow). The origin is the bottom of the
 * hull at its middle, and the bow points to local +z.
 */

/** How far the boat's origin sits below the water's surface. */
export const BOAT_SINK = 0.13;
/** Largest bob up and down, and roll and pitch in radians, as `place` rocks the boat. */
export const BOAT_SWAY = { bob: 0.03, roll: 0.025, pitch: 0.015 };

/** The size the model is built at. `boat.length` and `boat.beam` scale it from here. */
const LENGTH = 6;
const BEAM = 1;
/** Half-width of the planking; the rubbing strake takes it out to half the beam. */
const HB = BEAM / 2 - 0.025;
/** The hull's ends along z. The rudder behind the stern post makes up the rest of the length. */
const STERN = -2.6;
const BOW = 3;
/** Height of the hull's sides amidships, and of the floor of the hold, over the hull's bottom. */
const GUNWALE = 0.52;
/** High enough that the water, a flat sheet through the hull, never shows inside. */
export const HOLD_FLOOR = 0.28;
/** Where the open hold starts and ends. */
const HOLD: [number, number] = [-1, 1.9];

/** How high the water wets the rudder's oak, in the model, and how much darker it is there. */
export const WET = { to: 0.23, shade: 0.5 } as const;
/** The width of the painted rim on the cabin roof, in the model. */
const RIM = 0.05;

const BUCKETS = ['hull', 'timber', 'cloth', 'iron', 'rope', 'trimRed', 'trimOchre'] as const;
type Bucket = (typeof BUCKETS)[number];
type V = [number, number, number];

/** Flat-shaded triangles gathered by material, each with a shade that dims the colour. */
class Parts {
  private readonly pos = new Map<Bucket, number[]>();
  private readonly shade = new Map<Bucket, number[]>();

  private tri(b: Bucket, a: V, c: V, d: V, shade: number): void {
    let p = this.pos.get(b);
    let s = this.shade.get(b);
    if (!p || !s) {
      this.pos.set(b, (p = []));
      this.shade.set(b, (s = []));
    }
    p.push(...a, ...c, ...d);
    for (let i = 0; i < 3; i++) s.push(shade, shade, shade);
  }

  quad(b: Bucket, a: V, c: V, d: V, e: V, shade = 1): void {
    this.tri(b, a, c, d, shade);
    this.tri(b, a, d, e, shade);
  }

  /**
   * A three.js shape, placed at `at` and turned by `rot`. `b` may give each of its triangles its
   * own bucket.
   */
  add(
    b: Bucket | ((triangle: number) => Bucket),
    geo: THREE.BufferGeometry,
    at: V,
    shade = 1,
    rot: V = [0, 0, 0],
  ): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(...rot))
        .setPosition(new THREE.Vector3(...at)),
    );
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const v = (i: number): V => [p.getX(i), p.getY(i), p.getZ(i)];
    const bucket = typeof b === 'function' ? b : () => b;
    for (let i = 0; i < p.count; i += 3) this.tri(bucket(i / 3), v(i), v(i + 1), v(i + 2), shade);
  }

  box(b: Bucket, size: V, at: V, shade = 1, rot: V = [0, 0, 0]): void {
    this.add(b, new THREE.BoxGeometry(...size), at, shade, rot);
  }

  has(b: Bucket): boolean {
    return this.pos.has(b);
  }

  geometry(b: Bucket): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos.get(b) ?? [], 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.shade.get(b) ?? [], 3));
    geo.computeVertexNormals();
    return geo;
  }
}

/** How far along an end `z` is, from 0 where the sides run straight to 1 at the post. */
const endness = (z: number): number => {
  if (z > HOLD[1] - 0.1) return Math.min(1, (z - (HOLD[1] - 0.1)) / (BOW - HOLD[1] + 0.1));
  if (z < -1.7) return Math.min(1, (-1.7 - z) / (-1.7 - STERN));
  return 0;
};

/** Half the width of the planking at `z`: full amidships, rounding in to each post. */
const halfAt = (z: number): number => {
  const t = endness(z);
  return Math.max(0.045, HB * (1 - t ** 2.4) ** 0.6);
};

/** The sheer: the sides rise a little toward both ends. */
const sheerAt = (z: number): number => GUNWALE + 0.12 * endness(z) ** 2;

/** Stations along the hull, closer together toward the posts, where it curves fastest. */
const stations = (from: number, to: number): number[] => {
  const n = Math.max(1, Math.ceil((to - from) / 0.1));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

/** The planks of a side, bottom to top: heights at amidships, width there, and shade. */
const PLANKS: ReadonlyArray<{ y: [number, number]; f: [number, number]; b: Bucket; s: number }> = [
  { y: [0, 0.1], f: [0.7, 0.92], b: 'hull', s: 0.8 },
  { y: [0.1, 0.115], f: [0.92, 0.93], b: 'hull', s: 0.4 },
  { y: [0.115, 0.23], f: [0.93, 1], b: 'hull', s: 1 },
  { y: [0.23, 0.245], f: [1, 1], b: 'hull', s: 0.4 },
  { y: [0.245, 0.36], f: [1, 1], b: 'hull', s: 0.9 },
  { y: [0.36, 0.44], f: [1, 0.98], b: 'timber', s: 1 },
  { y: [0.44, 0.453], f: [0.98, 0.977], b: 'timber', s: 0.55 },
  { y: [0.453, 1], f: [0.977, 0.95], b: 'timber', s: 0.92 },
];

/** A height on the side at `z`: fixed up to the oak, then stretched to meet the sheer. */
const onSheer = (y: number, z: number): number =>
  y >= 1 ? sheerAt(z) : y > 0.36 ? 0.36 + ((y - 0.36) / (GUNWALE - 0.36)) * (sheerAt(z) - 0.36) : y;

function hull(p: Parts): void {
  const zs = stations(STERN, BOW);
  for (let i = 1; i < zs.length; i++) {
    const a = zs[i - 1] as number;
    const c = zs[i] as number;
    for (const side of [-1, 1]) {
      const at = (z: number, y: number, f: number): V => [side * halfAt(z) * f, onSheer(y, z), z];
      for (const k of PLANKS)
        p.quad(
          k.b,
          at(a, k.y[0], k.f[0]),
          at(c, k.y[0], k.f[0]),
          at(c, k.y[1], k.f[1]),
          at(a, k.y[1], k.f[1]),
          k.s,
        );
      // The bottom, keel to the first plank.
      p.quad('hull', [0, 0, a], [0, 0, c], at(c, 0, 0.7), at(a, 0, 0.7), 0.6);
      // The heavy rubbing strake, proud of the planking.
      const out = (z: number, y: number, d: number): V => [
        side * (halfAt(z) + d),
        onSheer(y, z),
        z,
      ];
      p.quad(
        'timber',
        out(a, 0.35, 0),
        out(c, 0.35, 0),
        out(c, 0.355, 0.025),
        out(a, 0.355, 0.025),
        0.45,
      );
      p.quad(
        'timber',
        out(a, 0.355, 0.025),
        out(c, 0.355, 0.025),
        out(c, 0.41, 0.025),
        out(a, 0.41, 0.025),
        0.62,
      );
      p.quad(
        'timber',
        out(a, 0.41, 0.025),
        out(c, 0.41, 0.025),
        out(c, 0.415, 0),
        out(a, 0.415, 0),
        0.75,
      );
      // The gunwale's top, and the inside of the planking down to the floor.
      const inner = (z: number, y: number): V => [
        side * Math.max(0, halfAt(z) * 0.95 - 0.065),
        y,
        z,
      ];
      p.quad(
        'timber',
        at(a, 1, 0.95),
        at(c, 1, 0.95),
        inner(c, sheerAt(c)),
        inner(a, sheerAt(a)),
        0.8,
      );
      p.quad(
        'timber',
        inner(a, sheerAt(a)),
        inner(c, sheerAt(c)),
        inner(c, HOLD_FLOOR),
        inner(a, HOLD_FLOOR),
        0.6,
      );
      // Floor of the hold, or the short decks at bow and stern.
      const open = c > HOLD[0] - 0.9 && a < HOLD[1];
      const y = (z: number): number => (open ? HOLD_FLOOR : sheerAt(z) - 0.035);
      const plank = open ? 0.5 : i % 2 ? 0.74 : 0.66;
      p.quad('timber', [0, y(a), a], [0, y(c), c], inner(c, y(c)), inner(a, y(a)), plank);
    }
  }
  // The decks' edges, facing into the hold.
  for (const z of [HOLD[0] - 0.9, HOLD[1]]) {
    const w = halfAt(z) * 0.95 - 0.065;
    const top = sheerAt(z) - 0.035;
    p.quad('timber', [-w, HOLD_FLOOR, z], [w, HOLD_FLOOR, z], [w, top, z], [-w, top, z], 0.55);
  }
  // Stem and stern posts, standing a little over the sides.
  p.box('hull', [0.1, sheerAt(BOW) + 0.14, 0.11], [0, (sheerAt(BOW) + 0.14) / 2, BOW - 0.055]);
  p.box('hull', [0.1, sheerAt(STERN) + 0.1, 0.1], [0, (sheerAt(STERN) + 0.1) / 2, STERN + 0.03]);
}

function cabin(p: Parts): void {
  const [z0, z1] = [-1.93, -1.05];
  const half = 0.37;
  const top = 0.92;
  const h = top - HOLD_FLOOR;
  const y = HOLD_FLOOR + h / 2;
  // Plank by plank, so the walls read as boards.
  const along = 5;
  for (let i = 0; i < along; i++) {
    const w = (z1 - z0) / along;
    for (const side of [-1, 1])
      p.box(
        'timber',
        [0.04, h, w - 0.008],
        [side * half, y, z0 + w * (i + 0.5)],
        i % 2 ? 0.82 : 0.94,
      );
  }
  for (let i = 0; i < 5; i++) {
    const w = (half * 2) / 5;
    for (const z of [z0, z1])
      p.box('timber', [w - 0.008, h, 0.04], [-half + w * (i + 0.5), y, z], i % 2 ? 0.76 : 0.88);
  }
  // The door, at the back, where the steerer would stand.
  p.box('timber', [0.26, h - 0.08, 0.02], [-0.07, y - 0.03, z0 - 0.028], 0.5);
  p.box('iron', [0.03, 0.03, 0.02], [0.02, y, z0 - 0.045]);
  // A slightly curved, tarred roof.
  const roof = (x: number): number => top + 0.13 * (1 - (x / 0.43) ** 2);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = -0.43 + (0.86 * i) / n;
    const c = -0.43 + (0.86 * (i + 1)) / n;
    // The sheet's outer edge is painted: a rim along both sides and both ends.
    const xs = [a, ...(i === 0 ? [a + RIM] : []), ...(i === n - 1 ? [c - RIM] : []), c];
    const zs = [z0 - 0.06, z0 - 0.06 + RIM, z1 + 0.06 - RIM, z1 + 0.06];
    for (let k = 0; k + 1 < xs.length; k++)
      for (let m = 0; m + 1 < zs.length; m++) {
        const [u, w] = [xs[k] as number, xs[k + 1] as number];
        const [from, to] = [zs[m] as number, zs[m + 1] as number];
        const rim =
          m !== 1 || (Math.max(Math.abs(u), Math.abs(w)) > 0.43 - 1e-6 && w - u < RIM + 1e-6);
        p.quad(
          rim ? 'trimRed' : 'hull',
          [u, roof(u), from],
          [w, roof(w), from],
          [w, roof(w), to],
          [u, roof(u), to],
          rim ? 1 : 1.25,
        );
      }
    for (const z of [z0 - 0.06, z1 + 0.06])
      p.quad(
        'timber',
        [a, top - 0.01, z],
        [c, top - 0.01, z],
        [c, roof(c), z],
        [a, roof(a), z],
        0.7,
      );
  }
  // The stovepipe.
  p.add('iron', new THREE.CylinderGeometry(0.055, 0.06, 0.32, 7), [0.19, 1.18, -1.3]);
  p.add('iron', new THREE.CylinderGeometry(0.072, 0.072, 0.035, 7), [0.19, 1.35, -1.3], 1.3);
}

/** The part of a convex (z, y) outline where `keep` of the height is not negative. */
function clip(
  outline: ReadonlyArray<[number, number]>,
  keep: (y: number) => number,
): Array<[number, number]> {
  return outline.flatMap(([z, y], i) => {
    const [zn, yn] = outline[(i + 1) % outline.length] as [number, number];
    const out: Array<[number, number]> = keep(y) >= 0 ? [[z, y]] : [];
    if (keep(y) * keep(yn) < 0) {
      const u = keep(y) / (keep(y) - keep(yn));
      out.push([z + (zn - z) * u, y + (yn - y) * u]);
    }
    return out;
  });
}

/** Which of the tiller's 16 segments, from the rudder's head, are painted. */
const BAND = { from: 11, to: 14 } as const;

/** The rudder and its tiller, which swing together about the stern post at `STERN`. */
function steering(p: Parts): void {
  // The blade: a profile in (z, y), given a little thickness.
  const blade: Array<[number, number]> = [
    [STERN - 0.01, 0.02],
    [-3, 0.06],
    [-3, 0.54],
    [-2.8, 0.74],
    [-2.72, 0.82],
    [STERN - 0.01, 0.82],
  ];
  const t = 0.035;
  // The blade, split where the water reaches: the oak below is darker, as wet wood is.
  for (const [wet, part] of [
    [true, clip(blade, (y) => WET.to - y)],
    [false, clip(blade, (y) => y - WET.to)],
  ] as const) {
    const shade = wet ? WET.shade : 1;
    part.forEach(([z, y], i) => {
      const [zn, yn] = part[(i + 1) % part.length] as [number, number];
      // Not along the split itself, which is inside the blade.
      if (Math.abs(y - WET.to) < 1e-6 && Math.abs(yn - WET.to) < 1e-6) return;
      p.quad('timber', [-t, y, z], [-t, yn, zn], [t, yn, zn], [t, y, z], 0.6 * shade);
    });
    for (const x of [-t, t])
      for (let i = 1; i + 1 < part.length; i++) {
        const [a, b, c] = [part[0], part[i], part[i + 1]] as Array<[number, number]>;
        p.quad(
          'timber',
          [x, a![1], a![0]],
          [x, b![1], b![0]],
          [x, c![1], c![0]],
          [x, c![1], c![0]],
          0.75 * shade,
        );
      }
  }
  for (const y of [0.2, 0.5]) p.box('iron', [0.09, 0.04, 0.24], [0, y, STERN - 0.12]);
  // The long curved tiller, up from the rudder's head toward the cabin.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.79, -2.7),
    new THREE.Vector3(0, 1.0, -2.55),
    new THREE.Vector3(0, 1.0, -2.3),
    new THREE.Vector3(0, 1.07, -2.04),
  ]);
  // Painted for a short way near the handle. The tube's triangles run along it, 12 to a segment.
  p.add(
    (i) => (i >= BAND.from * 12 && i < BAND.to * 12 ? 'trimOchre' : 'timber'),
    new THREE.TubeGeometry(curve, 16, 0.033, 6),
    [0, 0, 0],
    1.05,
  );
}

function cloth(p: Parts): void {
  const hoops = [-0.45, 0.07, 0.59, 1.11];
  const around = 12;
  const along = 6;
  /** A point of the arch: `a` from one gunwale (0) to the other (PI), `sag` pulling it in. */
  const at = (a: number, z: number, sag: number, out = 0): V => [
    -Math.cos(a) * (HB - 0.03 + out) * (1 - sag * 0.4),
    GUNWALE - 0.01 + Math.sin(a) ** 0.75 * (0.43 + out) * (1 - sag),
    z,
  ];
  for (let h = 0; h + 1 < hoops.length; h++) {
    const from = hoops[h] as number;
    const bay = (hoops[h + 1] as number) - from;
    for (let i = 0; i < along; i++) {
      const [u, w] = [i / along, (i + 1) / along];
      const [su, sw] = [u, w].map((v) => 0.16 * Math.sin(Math.PI * v)) as [number, number];
      for (let k = 0; k < around; k++) {
        const a = (Math.PI * k) / around;
        const b = (Math.PI * (k + 1)) / around;
        p.quad(
          'cloth',
          at(a, from + bay * u, su),
          at(b, from + bay * u, su),
          at(b, from + bay * w, sw),
          at(a, from + bay * w, sw),
          h % 2 ? 0.93 : 1,
        );
      }
    }
  }
  for (const z of hoops) {
    const curve = new THREE.CatmullRomCurve3(
      Array.from(
        { length: 13 },
        (_, k) => new THREE.Vector3(...at((Math.PI * k) / 12, z, 0, 0.012)),
      ),
    );
    p.add('timber', new THREE.TubeGeometry(curve, 24, 0.018, 5), [0, 0, 0], 0.7);
  }
}

function cargo(p: Parts): void {
  const barrel = (x: number, z: number): void => {
    const side = [
      [0.001, 0],
      [0.13, 0],
      [0.165, 0.17],
      [0.13, 0.34],
      [0.001, 0.34],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    p.add('timber', new THREE.LatheGeometry(side, 9), [x, HOLD_FLOOR, z], 0.78);
    for (const y of [0.06, 0.28])
      p.add('iron', new THREE.CylinderGeometry(0.152, 0.152, 0.025, 9, 1, true), [
        x,
        HOLD_FLOOR + y,
        z,
      ]);
  };
  const sack = (x: number, y: number, z: number, turn: number, shade: number): void => {
    const geo = new THREE.SphereGeometry(0.17, 7, 5);
    geo.scale(1, 0.72, 1.3);
    p.add('cloth', geo, [x, HOLD_FLOOR + y, z], shade, [0, turn, 0]);
  };
  barrel(-0.2, -0.77);
  barrel(0.18, -0.7);
  sack(0.02, 0.12, -0.33, 0.9, 0.62);
  barrel(0.2, 1.33);
  sack(-0.2, 0.11, 1.28, -0.2, 0.68);
  sack(-0.17, 0.11, 1.66, 0.4, 0.58);
  sack(-0.19, 0.3, 1.45, 1.2, 0.73);
  barrel(0.04, 0.4);
  // Cross-beams tie the sides together over the open hold.
  for (const z of [-0.98, -0.56, 1.18, 1.86])
    p.box('timber', [halfAt(z) * 1.9, 0.055, 0.075], [0, sheerAt(z) - 0.03, z], 0.7);
}

function fittings(p: Parts): void {
  // The towing mast, short and stout, where the towrope is made fast.
  const z = 1.82;
  p.add(
    'timber',
    new THREE.CylinderGeometry(0.062, 0.082, 1.06, 8),
    [0, HOLD_FLOOR + 0.53, z],
    0.9,
  );
  p.add('iron', new THREE.CylinderGeometry(0.078, 0.078, 0.06, 8), [0, 1.33, z]);
  p.box('iron', [0.22, 0.035, 0.035], [0, 1.22, z]);
  // A coil of rope on the fore deck.
  for (const [r, y] of [
    [0.14, 0],
    [0.11, 0.04],
  ] as const)
    p.add(
      'rope',
      new THREE.TorusGeometry(r, 0.028, 5, 14),
      [0.02, sheerAt(2.2) - 0.01 + y, 2.2],
      1,
      [Math.PI / 2, 0, 0],
    );
}

const geometries = (): Array<[Bucket, THREE.BufferGeometry]> => {
  const p = new Parts();
  hull(p);
  cabin(p);
  cloth(p);
  cargo(p);
  fittings(p);
  return BUCKETS.filter((b) => p.has(b)).map((b) => [b, p.geometry(b)]);
};

/** The rudder's meshes, their origin on the stern post's axis. */
const rudderGeometries = (): Array<[Bucket, THREE.BufferGeometry]> => {
  const p = new Parts();
  steering(p);
  return BUCKETS.filter((b) => p.has(b)).map((b) => [b, p.geometry(b).translate(0, 0, -STERN)]);
};

const part = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

export class CargoBoat {
  readonly group = new THREE.Group();
  private readonly inner = new THREE.Group();
  private readonly mats = new Map<Bucket, THREE.MeshStandardMaterial>();
  private readonly rudder = new THREE.Group();
  private rudderAngle = 0;

  constructor(cfg: Config = DEFAULT_CONFIG) {
    for (const bucket of BUCKETS) {
      const mat = sunlit(
        new THREE.MeshStandardMaterial({
          color: bucket === 'iron' ? '#2a2b2e' : '#9c845a',
          roughness: bucket === 'iron' ? 0.6 : 0.95,
          flatShading: true,
          vertexColors: true,
          transparent: true,
          side: THREE.DoubleSide,
        }),
      );
      this.mats.set(bucket, mat);
    }
    for (const [bucket, geo] of geometries())
      this.inner.add(part(bucket, geo, this.mats.get(bucket)!));
    for (const [bucket, geo] of rudderGeometries())
      this.rudder.add(part(`rudder-${bucket}`, geo, this.mats.get(bucket)!));
    this.rudder.name = 'rudder';
    this.rudder.position.z = STERN;
    this.inner.add(this.rudder);
    this.group.add(this.inner);
    this.configure(cfg);
  }

  /** Take the size and colours from the settings. */
  configure({ boat, look }: Config): void {
    this.inner.scale.set(boat.beam / BEAM, 1, boat.length / LENGTH);
    this.mats.get('hull')?.color.set(look.boatHull);
    this.mats.get('timber')?.color.set(look.boatTimber);
    this.mats.get('cloth')?.color.set(look.boatCloth);
    this.mats.get('trimRed')?.color.set(look.boatTrimRed);
    this.mats.get('trimOchre')?.color.set(look.boatTrimOchre);
    this.setRudder(this.rudderAngle);
  }

  /**
   * Put the rudder over by `angle` radians, signed like the turn it makes: positive as the heading
   * `atan2(x, z)` grows. The blade goes to the inside of that turn and the tiller to the outside.
   */
  setRudder(angle: number): void {
    this.rudderAngle = angle;
    const { x, z } = this.inner.scale;
    // The model is stretched unevenly to its size, so turn it by what shows as `angle`.
    this.rudder.rotation.y = -Math.atan((Math.tan(angle) * z) / x);
  }

  setAlpha(a: number): void {
    for (const m of this.mats.values()) m.opacity = a;
    this.group.visible = a > 0.01;
  }

  /**
   * Float on water whose surface is at `y`, at `at`, facing along `dir`, with a slow bob, rocked
   * over by `rock` radians besides.
   */
  place(at: Pt, y: number, dir: Pt, time: number, rock = 0): void {
    this.group.position.set(at.x, y - BOAT_SINK + Math.sin(time * 1.3) * BOAT_SWAY.bob, at.z);
    this.group.rotation.y = Math.atan2(dir.x, dir.z);
    this.inner.rotation.z = Math.sin(time * 0.9) * BOAT_SWAY.roll + rock;
    this.inner.rotation.x = Math.sin(time * 1.1 + 1) * BOAT_SWAY.pitch;
  }

  dispose(): void {
    this.inner.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of this.mats.values()) m.dispose();
  }
}
