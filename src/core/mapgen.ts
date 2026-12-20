import { Heightmap, GRID_N, GRID_SPACING, type Pt } from './heightmap';
import { createNoise2D, fbm, lerp, mulberry32, smoothstep } from './noise';
import { DEFAULT_CONFIG, type Config } from './config';
import { FLOWER_COLORS, type Flower, type TreeSpec } from './nature';
import { layVillagePath, type VillagePath } from './villagePath';

/** Water level at the lock, and the height of the flat pads. */
export const LOCK_LEVEL = 6;
export const LOCK_HALF_LENGTH = 2.2;
export const STUB_START = 3;
export const STUB_SAMPLES = 7;
/** How far behind the lock centre the feeder canal meets the chamber. */
export const FEEDER_JOIN = LOCK_HALF_LENGTH;
export const SAMPLE_SPACING = 0.5;
export const DOCK_RADIUS = 3.5;
/** The player's canal joins the outflow canal when its end is this close to the dock. */
export const OUTFLOW_CONNECT = 2.5;

export type HouseKind = 'house' | 'inn' | 'cottage' | 'church';

/** A building in the village. Local +z is the front, where the door is. */
export interface House {
  x: number;
  z: number;
  /** Rotation about the vertical axis, set so the front faces the village green. */
  yaw: number;
  /** Width along the ridge, and depth front to back. */
  w: number;
  d: number;
  kind: HouseKind;
  /** Radius of a circle that covers the building. Canals keep clear of it. */
  radius: number;
  /** Chooses the roof, colours and details, so a seed always builds the same village. */
  seed: number;
}

/** A little English village on flat ground, kept clear of the guaranteed route. */
export interface Village {
  center: Pt;
  /** Everything inside this radius is dead flat at `level`. */
  flatRadius: number;
  level: number;
  houses: House[];
  trees: Pt[];
  well: Pt;
  green: number;
}

/** The village clearing is flat out to this radius and blends back to the hills over the next. */
export const VILLAGE_FLAT = 18;
export const VILLAGE_BLEND = 7;

export interface MapData {
  seed: number;
  hm: Heightmap;
  /** Water level in the lock, equal to the ground height at the lock. */
  H: number;
  lock: { pos: Pt; dir: Pt };
  dock: { pos: Pt; dir: Pt };
  /** Dry, pre-dug samples just beyond the lock. */
  stub: Pt[];
  /** The supply canal, always full, running from the map edge to the back of the lock. */
  feeder: Pt[];
  /** Samples along the lock chamber, carved into the ground. */
  chamber: Pt[];
  /** The dry canal that continues from the dock off the map edge. Sample 0 is the dock. */
  outflow: Pt[];
  /** A forgiving route around the hill, from just past the stub to the dock. */
  route: Pt[];
  /** The hill that blocks a straight dig. */
  hill: Pt;
  /** A village on the far side of the hill from the route. Canals cannot pass through it. */
  village: Village;
  /** Every tree: the village's own, then woodland across the map, thicker on slopes and hills. */
  trees: TreeSpec[];
  /** Wildflowers, in patches. */
  flowers: Flower[];
  /** The old path from map edge to map edge through the village, or null when it is turned off. */
  path: VillagePath | null;
}

export interface MapOptions {
  /** Woodland density, 1 by default. 0 leaves only the village's trees. */
  treeDensity?: number;
  /** Wildflower density, 1 by default. 0 grows none. */
  flowerDensity?: number;
  /** The village path settings; the defaults when left out. */
  path?: Config['path'];
}

function bezier(a: Pt, c: Pt, b: Pt, t: number): Pt {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    z: u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  };
}

function resample(points: Pt[], spacing: number): Pt[] {
  const out: Pt[] = [points[0] as Pt];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    let d = spacing - carry;
    while (d <= len) {
      const t = d / len;
      out.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) });
      d += spacing;
    }
    carry = len - (d - spacing);
  }
  return out;
}

function distToPolyline(p: Pt, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1] as Pt;
    const b = poly[i] as Pt;
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
    const d = Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t));
    if (d < best) best = d;
  }
  return best;
}

/** Lay out a timber-framed village around a green, deterministically for a seed. */
function layoutVillage(center: Pt, seed: number, level: number): Village {
  const rand = mulberry32(seed * 131 + 7);
  const houses: House[] = [];
  const faceCentre = (x: number, z: number): number => Math.atan2(center.x - x, center.z - z);
  const add = (
    kind: HouseKind,
    r: number,
    angle: number,
    w: number,
    d: number,
    radius: number,
  ): void => {
    const x = center.x + Math.cos(angle) * r;
    const z = center.z + Math.sin(angle) * r;
    houses.push({
      x,
      z,
      yaw: faceCentre(x, z),
      w,
      d,
      kind,
      radius,
      seed: Math.floor(rand() * 1e6),
    });
  };
  const base = rand() * Math.PI * 2;
  for (let i = 0; i < 5; i++) {
    const a = base + (i * Math.PI * 2) / 5 + (rand() - 0.5) * 0.1;
    const r = 7.6 + (rand() - 0.5) * 0.6;
    if (i === 0) add('inn', r, a, 6.2, 4.4, Math.hypot(6.2, 4.4) / 2 + 0.3);
    else {
      const w = 4.2 + rand() * 1.0;
      const d = 3.4 + rand() * 0.6;
      add('house', r, a, w, d, Math.hypot(w, d) / 2 + 0.3);
    }
  }
  // The church stands a little way off, with its tower toward the green.
  const churchAngle = base + Math.PI;
  add('church', 13.4, churchAngle, 3, 6, 4.2);
  for (const k of [-1, 1, 0]) {
    const w = 3.4 + rand() * 0.5;
    const d = 3 + rand() * 0.4;
    add(
      'cottage',
      12.6,
      churchAngle + (k === 0 ? Math.PI : k * 2.1) + (rand() - 0.5) * 0.2,
      w,
      d,
      Math.hypot(w, d) / 2 + 0.3,
    );
  }
  const trees: Pt[] = [];
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2;
    const r = 19 + rand() * 4;
    trees.push({ x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r });
  }
  return {
    center,
    flatRadius: VILLAGE_FLAT,
    level,
    houses,
    trees,
    well: { ...center },
    green: 3.3,
  };
}

interface NatureContext {
  A: Pt;
  B: Pt;
  feederLine: Pt[];
  outflowLine: Pt[];
  village: Village;
  H: number;
  /** The village path, which trees and flowers keep off. */
  path: Pt[];
  pathClear: number;
}

/** How steep the ground is at a point, as a rise over a run. */
function slopeAt(hm: Heightmap, x: number, z: number): number {
  const e = 1;
  const dx = (hm.groundAt(x + e, z) - hm.groundAt(x - e, z)) / (2 * e);
  const dz = (hm.groundAt(x, z + e) - hm.groundAt(x, z - e)) / (2 * e);
  return Math.hypot(dx, dz);
}

/** True if (x, z) is clear of the lock and dock, the supply and outflow canals, and the village. */
function openGround(
  c: NatureContext,
  x: number,
  z: number,
  near: number,
  village: number,
): boolean {
  const p = { x, z };
  if (Math.hypot(x - c.A.x, z - c.A.z) < near + 2) return false;
  if (Math.hypot(x - c.B.x, z - c.B.z) < near + 2) return false;
  if (distToPolyline(p, c.feederLine) < near - 5) return false;
  if (distToPolyline(p, c.outflowLine) < near - 5) return false;
  if (c.path.length > 1 && distToPolyline(p, c.path) < c.pathClear) return false;
  return (
    Math.hypot(x - c.village.center.x, z - c.village.center.z) > c.village.flatRadius + village
  );
}

/**
 * Woodland across the map from a seed. It is sparse on flat ground and thickens on steep slopes
 * and up on the hills, in loose clumps. Trees keep off the lock and dock, both supply canals and
 * the village clearing, but may stand on the route, where they are cleared when it is dug.
 */
function growWoodland(
  hm: Heightmap,
  seed: number,
  density: number,
  ctx: NatureContext,
): TreeSpec[] {
  if (density <= 0) return [];
  const rand = mulberry32(seed * 1013 + 29);
  const clump = createNoise2D(seed * 31 + 5);
  const half = hm.halfExtent;
  const step = 3;
  const out: TreeSpec[] = [];
  for (let gz = -half + 2; gz < half - 2; gz += step) {
    for (let gx = -half + 2; gx < half - 2; gx += step) {
      const x = gx + (rand() - 0.5) * step * 0.8;
      const z = gz + (rand() - 0.5) * step * 0.8;
      const roll = rand();
      const seedOut = Math.floor(rand() * 1e6);
      if (Math.abs(x) > half - 2 || Math.abs(z) > half - 2) continue;
      if (!openGround(ctx, x, z, 14, 2)) continue;
      const s = slopeAt(hm, x, z);
      const high = smoothstep(2, 6, hm.groundAt(x, z) - ctx.H);
      const p =
        (0.035 + 0.5 * smoothstep(0.08, 0.4, s) + 0.18 * high) *
        (0.55 + 0.9 * (0.5 + 0.5 * clump(x * 0.07, z * 0.07))) *
        density;
      if (roll < Math.min(0.9, p)) out.push({ x, z, seed: seedOut });
    }
  }
  return out;
}

const FLOWER_PATCHES = 40;

/** Small patches of wildflowers on gentle ground, from a seed. */
function growFlowers(hm: Heightmap, seed: number, density: number, ctx: NatureContext): Flower[] {
  if (density <= 0) return [];
  const rand = mulberry32(seed * 977 + 41);
  const half = hm.halfExtent - 5;
  const want = Math.round(FLOWER_PATCHES * density);
  const out: Flower[] = [];
  let patches = 0;
  for (let tries = 0; tries < want * 12 && patches < want; tries++) {
    const cx = (rand() * 2 - 1) * half;
    const cz = (rand() * 2 - 1) * half;
    if (!openGround(ctx, cx, cz, 12, 1) || slopeAt(hm, cx, cz) > 0.22) continue;
    const main = Math.floor(rand() * FLOWER_COLORS.length);
    const accent = Math.floor(rand() * FLOWER_COLORS.length);
    const radius = 1 + rand() * 1.2;
    const count = 7 + Math.floor(rand() * 9);
    // The whole patch keeps off the path, not just its middle.
    if (
      ctx.path.length > 1 &&
      distToPolyline({ x: cx, z: cz }, ctx.path) < ctx.pathClear + radius
    ) {
      continue;
    }
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const r = radius * Math.sqrt(rand());
      const f = {
        x: cx + Math.cos(a) * r,
        z: cz + Math.sin(a) * r,
        seed: Math.floor(rand() * 1e6),
        color: rand() < 0.7 ? main : accent,
        patch: patches,
      };
      out.push(f);
    }
    patches++;
  }
  return out;
}

export function generateMap(seed: number, n: number = GRID_N, opts: MapOptions = {}): MapData {
  const spacing = n === GRID_N ? GRID_SPACING : ((GRID_N - 1) * GRID_SPACING) / (n - 1);
  const H = LOCK_LEVEL;
  const rand = mulberry32(seed * 7919 + 13);
  const side = rand() < 0.5 ? -1 : 1;
  const A: Pt = { x: -50, z: (rand() - 0.5) * 20 };
  const B: Pt = { x: 50, z: (rand() - 0.5) * 20 };
  const mid: Pt = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
  const C: Pt = { x: mid.x, z: mid.z + side * 34 };

  const lenA = Math.hypot(C.x - A.x, C.z - A.z);
  const lockDir = { x: (C.x - A.x) / lenA, z: (C.z - A.z) / lenA };
  const half = ((n - 1) * spacing) / 2;
  const back = { x: -lockDir.x, z: -lockDir.z };
  const tx = Math.abs(back.x) < 1e-6 ? Infinity : ((back.x > 0 ? half : -half) - A.x) / back.x;
  const tz = Math.abs(back.z) < 1e-6 ? Infinity : ((back.z > 0 ? half : -half) - A.z) / back.z;
  const reachEdge = Math.min(tx, tz) - 0.05;
  const edgePoint = { x: A.x + back.x * reachEdge, z: A.z + back.z * reachEdge };
  const feederLine: Pt[] = [A, edgePoint];
  const feeder: Pt[] = [];
  const steps = Math.floor((reachEdge - FEEDER_JOIN) / SAMPLE_SPACING);
  // The first sample sits exactly at the map edge, so the stone lining and the water reach it.
  const firstK = FEEDER_JOIN + steps * SAMPLE_SPACING;
  if (reachEdge - firstK > 1e-6) {
    feeder.push({ x: A.x + back.x * reachEdge, z: A.z + back.z * reachEdge });
  }
  for (let k = steps; k >= 0; k--) {
    const d = FEEDER_JOIN + k * SAMPLE_SPACING;
    feeder.push({ x: A.x + back.x * d, z: A.z + back.z * d });
  }
  const chamber: Pt[] = [];
  for (let d = -LOCK_HALF_LENGTH; d <= LOCK_HALF_LENGTH + 1e-9; d += SAMPLE_SPACING) {
    chamber.push({ x: A.x + lockDir.x * d, z: A.z + lockDir.z * d });
  }

  const lenB0 = Math.hypot(B.x - C.x, B.z - C.z);
  const fwd = { x: (B.x - C.x) / lenB0, z: (B.z - C.z) / lenB0 };
  const ox = Math.abs(fwd.x) < 1e-6 ? Infinity : ((fwd.x > 0 ? half : -half) - B.x) / fwd.x;
  const oz = Math.abs(fwd.z) < 1e-6 ? Infinity : ((fwd.z > 0 ? half : -half) - B.z) / fwd.z;
  const outLen = Math.min(ox, oz) - 0.05;
  const outflowLine: Pt[] = [B, { x: B.x + fwd.x * outLen, z: B.z + fwd.z * outLen }];
  const outflow: Pt[] = [];
  for (let d = 0; d <= outLen + 1e-9; d += SAMPLE_SPACING) {
    outflow.push({ x: B.x + fwd.x * d, z: B.z + fwd.z * d });
  }
  // The last sample sits exactly at the map edge.
  const lastOut = outflow[outflow.length - 1] as Pt;
  if (Math.hypot(lastOut.x - B.x - fwd.x * outLen, lastOut.z - B.z - fwd.z * outLen) > 1e-6) {
    outflow.push({ x: B.x + fwd.x * outLen, z: B.z + fwd.z * outLen });
  }

  const curve: Pt[] = [];
  for (let i = 0; i <= 160; i++) curve.push(bezier(A, C, B, i / 160));
  const route = resample(curve, 1);

  // The village goes on the far side of the straight line from the route, past the hill, on the
  // way a player might go to avoid the hill. It sits clear of the guaranteed route.
  const abLen = Math.hypot(B.x - A.x, B.z - A.z);
  const ab = { x: (B.x - A.x) / abLen, z: (B.z - A.z) / abLen };
  let away = { x: -ab.z, z: ab.x };
  if ((C.x - mid.x) * away.x + (C.z - mid.z) * away.z > 0) away = { x: -away.x, z: -away.z };
  const clearance = VILLAGE_FLAT + VILLAGE_BLEND + 2;
  const villageOk = (p: Pt): boolean =>
    Math.abs(p.x) < half - clearance &&
    Math.abs(p.z) < half - clearance &&
    distToPolyline(p, curve) > clearance &&
    distToPolyline(p, [A, B]) > clearance - 1 &&
    distToPolyline(p, feederLine) > clearance &&
    distToPolyline(p, outflowLine) > clearance;
  let villageCentre: Pt | null = null;
  for (const t of [0.68, 0.74, 0.62, 0.8, 0.56]) {
    for (const lat of [26, 28, 30, 24]) {
      const p = {
        x: A.x + ab.x * abLen * t + away.x * lat,
        z: A.z + ab.z * abLen * t + away.z * lat,
      };
      if (!villageCentre && villageOk(p)) villageCentre = p;
    }
  }
  const village = layoutVillage(
    villageCentre ?? {
      x: A.x + ab.x * abLen * 0.68 + away.x * 26,
      z: A.z + ab.z * abLen * 0.68 + away.z * 26,
    },
    seed,
    H,
  );

  const n1 = createNoise2D(seed * 31 + 1);
  const n2 = createNoise2D(seed * 31 + 2);
  const n3 = createNoise2D(seed * 31 + 3);
  const hillSigma = 9;

  const hm = new Heightmap(n, spacing);
  for (let iz = 0; iz < n; iz++) {
    const z = hm.worldOf(iz);
    for (let ix = 0; ix < n; ix++) {
      const x = hm.worldOf(ix);
      const edge = 5 * smoothstep(38, 64, Math.max(Math.abs(x), Math.abs(z)));
      const hillD2 = (x - mid.x) ** 2 + (z - mid.z) ** 2;
      const hill = 6.5 * Math.exp(-hillD2 / (2 * hillSigma * hillSigma));
      let g =
        H + 3.2 * fbm(n1, x * 0.035, z * 0.035) + 0.8 * fbm(n2, x * 0.12, z * 0.12) + edge + hill;
      const wc = smoothstep(7, 18, distToPolyline({ x, z }, curve));
      g = lerp(H + 0.4 * n3(x * 0.08, z * 0.08), g, wc);
      g = lerp(H, g, smoothstep(7, 18, distToPolyline({ x, z }, feederLine)));
      g = lerp(H, g, smoothstep(7, 18, distToPolyline({ x, z }, outflowLine)));
      g = lerp(
        H,
        g,
        smoothstep(
          VILLAGE_FLAT,
          VILLAGE_FLAT + VILLAGE_BLEND,
          Math.hypot(x - village.center.x, z - village.center.z),
        ),
      );
      g = lerp(H, g, smoothstep(5, 10, Math.hypot(x - A.x, z - A.z)));
      g = lerp(H, g, smoothstep(4, 8, Math.hypot(x - B.x, z - B.z)));
      hm.original[hm.index(ix, iz)] = g;
    }
  }
  hm.surface.set(hm.original);

  const pathCfg = opts.path ?? DEFAULT_CONFIG.path;
  const keptRoute = route.filter((p) => Math.hypot(p.x - A.x, p.z - A.z) > 8);
  const path = pathCfg.enabled
    ? layVillagePath(
        { hm, A, B, route: keptRoute, feederLine, outflowLine, village },
        pathCfg,
        seed,
      )
    : null;
  const pathPts = path?.points ?? [];
  const pathClear = pathCfg.width / 2 + 1;
  // The village's own trees keep off the path too.
  if (pathPts.length > 1) {
    village.trees = village.trees.filter((t) => distToPolyline(t, pathPts) >= pathClear);
  }
  const natureCtx: NatureContext = {
    A,
    B,
    feederLine,
    outflowLine,
    village,
    H,
    path: pathPts,
    pathClear,
  };
  const lenB = Math.hypot(B.x - C.x, B.z - C.z);
  const dockDir = { x: (B.x - C.x) / lenB, z: (B.z - C.z) / lenB };
  const stub: Pt[] = [];
  for (let i = 0; i < STUB_SAMPLES; i++) {
    const d = STUB_START + i * SAMPLE_SPACING;
    stub.push({ x: A.x + lockDir.x * d, z: A.z + lockDir.z * d });
  }
  return {
    seed,
    hm,
    H,
    lock: { pos: A, dir: lockDir },
    dock: { pos: B, dir: dockDir },
    stub,
    feeder,
    chamber,
    outflow,
    route: keptRoute,
    hill: mid,
    village,
    trees: [
      ...village.trees.map((t, i) => ({ x: t.x, z: t.z, seed: i * 17 + 5 })),
      ...growWoodland(hm, seed, opts.treeDensity ?? 1, natureCtx),
    ],
    flowers: growFlowers(hm, seed, opts.flowerDensity ?? 1, natureCtx),
    path,
  };
}
