import { distToPolyline } from './geometry';
import { groundShape, type HeightAt } from './groundShape';
import type { Pt } from './heightmap';
import type { MapData } from './mapgen';
import { mulberry32, smoothstep } from './noise';
import { sheetContours } from './sheetContours';

/**
 * The sketch of the country past the map's edges, as the survey would draw it: contours, hachured
 * hills, woods, and the canals and the path carried on. All of it follows from the map's seed.
 */

export interface SheetOptions {
  /** How far the sheet reaches from the map's centre. */
  extent: number;
  /** Clumps of woods marks. */
  woods: number;
  /** Hachured hills. */
  hills: number;
  /** The height between one contour and the next. */
  interval: number;
}

export interface TreeMark {
  x: number;
  z: number;
  size: number;
}

export interface Stroke {
  /** The heavy end, uphill. */
  top: Pt;
  foot: Pt;
}

export interface Hill {
  summit: Pt;
  radius: number;
  strokes: Stroke[];
}

export interface SheetSketch {
  /** Contour segments, `x0, z0, x1, z1`. */
  contours: Float32Array;
  hills: Hill[];
  woods: TreeMark[][];
  /** Each line starts where the map's own ends, and runs out to the sheet's edge. */
  feeder: Pt[];
  outflow: Pt[];
  path: Pt[][];
}

/** Drawings stand this far past the map's edge at least, and this far at most. */
const NEAR = 4;
const FAR = 110;
/** How far past the edge the canals' valleys take to reach their full width. */
const VALLEY_BLEND = 10;
/** The rings of strokes round a hill's top, each as a share of its radius and its stroke count. */
const HILL_RINGS = [
  { from: 0.3, to: 0.62, count: 14 },
  { from: 0.68, to: 1, count: 24 },
];

/** How far a point is outside the square of half-width `half`: 0 on the map. */
export function offMap(half: number, p: Pt): number {
  return Math.hypot(Math.max(Math.abs(p.x) - half, 0), Math.max(Math.abs(p.z) - half, 0));
}

/** Carry a line on from `end`, heading away from `back`, to the edge of the sheet. */
function carryOn(end: Pt, back: Pt, extent: number): Pt[] {
  const len = Math.hypot(end.x - back.x, end.z - back.z);
  const dir = { x: (end.x - back.x) / len, z: (end.z - back.z) / len };
  const reach = (p: number, d: number): number =>
    Math.abs(d) < 1e-9 ? Infinity : ((d > 0 ? extent : -extent) - p) / d;
  const t = Math.min(reach(end.x, dir.x), reach(end.z, dir.z));
  return [{ ...end }, { x: end.x + dir.x * t, z: end.z + dir.z * t }];
}

/**
 * The ground past the edges. It is the map's own formula, with the canals' valleys carried on as
 * the canals are. Right at the edge it is exactly the map's, so the contours meet.
 */
export function countryShape(map: MapData, feeder: Pt[], outflow: Pt[]): HeightAt {
  const half = map.hm.halfExtent;
  const near = groundShape(map.ground);
  const carried = groundShape({
    ...map.ground,
    feederLine: [...map.ground.feederLine, feeder[1] as Pt],
    outflowLine: [...map.ground.outflowLine, outflow[1] as Pt],
  });
  return (x, z) => {
    const w = smoothstep(0, VALLEY_BLEND, offMap(half, { x, z }));
    if (w <= 0) return near(x, z);
    if (w >= 1) return carried(x, z);
    return near(x, z) * (1 - w) + carried(x, z) * w;
  };
}

/** A point in the ring round the map where the drawings go, more of them near it. */
function ringPoint(rand: () => number, half: number, far: number): Pt {
  const outer = half + far;
  for (;;) {
    const p = { x: (rand() * 2 - 1) * outer, z: (rand() * 2 - 1) * outer };
    const off = offMap(half, p);
    if (off >= NEAR && rand() < 1 - (0.7 * off) / (far * Math.SQRT2)) return p;
  }
}

/** The highest tops in the ring, apart from one another. */
function summits(heightAt: HeightAt, half: number, far: number, want: number): Pt[] {
  const step = 4;
  const outer = half + far;
  const found: Array<{ p: Pt; h: number; top: boolean }> = [];
  for (let z = -outer; z <= outer; z += step) {
    for (let x = -outer; x <= outer; x += step) {
      const p = { x, z };
      if (offMap(half, p) < 14) continue;
      const h = heightAt(x, z);
      const top = [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ].every(([dx, dz]) => heightAt(x + (dx as number), z + (dz as number)) <= h);
      found.push({ p, h, top });
    }
  }
  // True tops first, then, if there are too few, the highest ground left.
  found.sort((a, b) => Number(b.top) - Number(a.top) || b.h - a.h);
  const out: Pt[] = [];
  for (const { p } of found) {
    if (out.length >= want) break;
    if (out.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 34)) out.push(p);
  }
  return out;
}

/** Short strokes down the slopes round a top, as far out as the ground goes on falling. */
function hachure(heightAt: HeightAt, half: number, summit: Pt, rand: () => number): Hill {
  const top = heightAt(summit.x, summit.z);
  let radius = 6;
  while (radius < 12) {
    const fallen = [0, 1, 2, 3].reduce((sum, k) => {
      const a = (k * Math.PI) / 2;
      return sum + top - heightAt(summit.x + Math.cos(a) * radius, summit.z + Math.sin(a) * radius);
    }, 0);
    if (fallen / 4 > 1.6) break;
    radius += 1;
  }
  radius = Math.min(radius, offMap(half, summit) - 1);
  const strokes: Stroke[] = [];
  for (const ring of HILL_RINGS) {
    for (let i = 0; i < ring.count; i++) {
      const a = ((i + 0.5 * (rand() - 0.5)) / ring.count) * Math.PI * 2;
      const at = (r: number): Pt => ({
        x: summit.x + Math.cos(a) * r,
        z: summit.z + Math.sin(a) * r,
      });
      const from = radius * (ring.from + 0.08 * (rand() - 0.5));
      strokes.push({ top: at(from), foot: at(radius * (ring.to - 0.12 * rand())) });
    }
  }
  return { summit, radius, strokes };
}

/** Clumps of trees, thicker on slopes and high ground as the map's woodland is. */
function woodland(
  heightAt: HeightAt,
  map: MapData,
  want: number,
  keepOff: Pt[][],
  hills: Hill[],
  far: number,
  rand: () => number,
): TreeMark[][] {
  const half = map.hm.halfExtent;
  const out: TreeMark[][] = [];
  const centres: Pt[] = [];
  for (let tries = 0; out.length < want && tries < want * 60; tries++) {
    const c = ringPoint(rand, half, far);
    const slope = Math.hypot(
      heightAt(c.x + 1, c.z) - heightAt(c.x - 1, c.z),
      heightAt(c.x, c.z + 1) - heightAt(c.x, c.z - 1),
    );
    const likely =
      0.25 + 2 * smoothstep(0.16, 0.8, slope) + 0.4 * smoothstep(2, 6, heightAt(c.x, c.z) - map.H);
    if (rand() > likely) continue;
    if (centres.some((q) => Math.hypot(c.x - q.x, c.z - q.z) < 10)) continue;
    if (keepOff.some((line) => distToPolyline(c, line) < 8)) continue;
    if (hills.some((h) => Math.hypot(c.x - h.summit.x, c.z - h.summit.z) < h.radius + 3)) continue;
    const trees: TreeMark[] = [];
    const count = 4 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand();
      const r = i === 0 ? 0 : 2 + rand() * 1.8;
      const tree = {
        x: c.x + Math.cos(a) * r,
        z: c.z + Math.sin(a) * r,
        size: 1.4 + rand() * 0.8,
      };
      if (offMap(half, tree) > tree.size) trees.push(tree);
    }
    if (trees.length === 0) continue;
    centres.push(c);
    // Furthest first, so a nearer tree is drawn over one behind it.
    out.push(trees.sort((a, b) => a.z - b.z));
  }
  return out;
}

export function sketchSheet(map: MapData, opts: SheetOptions): SheetSketch {
  const half = map.hm.halfExtent;
  const extent = Math.max(opts.extent, half + 20);
  const far = Math.min(FAR, extent - half - 4);
  const rand = mulberry32(map.seed * 4111 + 3);
  // The feeder's first sample and the outflow's last are at the map's edges.
  const feeder = carryOn(map.feeder[0] as Pt, map.feeder[map.feeder.length - 1] as Pt, extent);
  const outflow = carryOn(map.outflow[map.outflow.length - 1] as Pt, map.outflow[0] as Pt, extent);
  const pts = map.path?.points ?? [];
  const path =
    pts.length > 1
      ? [
          carryOn(pts[0] as Pt, pts[1] as Pt, extent),
          carryOn(pts[pts.length - 1] as Pt, pts[pts.length - 2] as Pt, extent),
        ]
      : [];
  const heightAt = countryShape(map, feeder, outflow);
  const hills = summits(heightAt, half, far, opts.hills).map((s) =>
    hachure(heightAt, half, s, rand),
  );
  return {
    contours: sheetContours(heightAt, {
      half,
      spacing: map.hm.spacing,
      extent,
      interval: opts.interval,
    }),
    hills,
    woods: woodland(heightAt, map, opts.woods, [feeder, outflow, ...path], hills, far, rand),
    feeder,
    outflow,
    path,
  };
}
