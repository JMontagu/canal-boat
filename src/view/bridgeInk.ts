import * as THREE from 'three';
import { FACE_RING, KEYSTONE, laneAt, wingAt, type BridgeShape } from '../core/bridgeShape';
import { mulberry32 } from '../core/noise';
import type { BridgeMaterial } from '../core/bridgeShape';

/** Pixels across the drawing, and the margin of paper round the masonry, in units. */
const WIDE = 1024;
const MARGIN = 0.4;
/** The paper's foot below the water, and over the parapet at the crown. */
const BELOW = 0.15;
const OVER = 0.45;
/** How far each wing of the paper is folded toward the inked face. */
export const WING_FOLD = Math.PI / 6;

export interface Elevation {
  /** `u` of the paper's left and right edges. */
  from: number;
  to: number;
  /** The paper's height over its foot, and how far the foot is below the water. */
  height: number;
  below: number;
  /** Where the creases are, as shares of the width from the left. */
  creases: [number, number];
}

export function elevationOf(shape: BridgeShape): Elevation {
  const from = shape.crown - shape.ends[0].reach - MARGIN;
  const to = shape.crown + shape.ends[1].reach + MARGIN;
  const at = (u: number): number => (u - from) / (to - from);
  return {
    from,
    to,
    height: Math.max(shape.top, ...shape.ends.map((x) => x.land)) + shape.parapet + OVER + BELOW,
    below: BELOW,
    creases: [at(shape.crown - wingAt(shape)), at(shape.crown + wingAt(shape))],
  };
}

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];

function canvas(e: Elevation, draw: (ctx: Ctx, at: (u: number, h: number) => Point) => void) {
  if (typeof document === 'undefined') return null;
  const unit = WIDE / (e.to - e.from);
  const c = document.createElement('canvas');
  c.width = WIDE;
  c.height = Math.round(e.height * unit);
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  draw(ctx, (u, h) => [(u - e.from) * unit, c.height - (h + e.below) * unit]);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function trace(ctx: Ctx, points: Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

const ends = (s: BridgeShape): [number, number] => [
  s.crown - s.ends[0].reach,
  s.crown + s.ends[1].reach,
];

/** The bridge's outline: its piers, and the parapet's hump between them. */
function outline(shape: BridgeShape, at: (u: number, h: number) => Point): Point[] {
  const [a, b] = ends(shape);
  const lip = (u: number): number => laneAt(shape, u) + shape.parapet;
  const pier = (u: number): Point[] => [at(u - 0.3, lip(u) + 0.3), at(u + 0.3, lip(u) + 0.3)];
  const run: Point[] = [];
  for (let i = 0; i <= 60; i++) {
    const u = a + 0.3 + ((b - a - 0.6) * i) / 60;
    run.push(at(u, lip(u)));
  }
  return [at(a - 0.3, -BELOW), ...pier(a), ...run, ...pier(b), at(b + 0.3, -BELOW)];
}

/** The paper, cut out round the bridge with a little margin: white, for tinting parchment. */
export function elevationPaper(shape: BridgeShape): THREE.CanvasTexture | null {
  const e = elevationOf(shape);
  return canvas(e, (ctx, at) => {
    ctx.fillStyle = ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = 'round';
    ctx.lineWidth = WIDE * 0.03;
    trace(ctx, outline(shape, at));
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    // Pressed folds, a soft shadow beside each.
    ctx.globalCompositeOperation = 'source-atop';
    for (const share of e.creases) {
      const x = WIDE * share;
      const shade = ctx.createLinearGradient(x - 12, 0, x + 12, 0);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(0.45, 'rgba(90,70,40,0.3)');
      shade.addColorStop(0.62, 'rgba(255,255,255,0.9)');
      shade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(x - 12, 0, 24, ctx.canvas.height);
    }
  });
}

/** The elevation in ink: arch ring and keystone, coursed walls, parapet, wing walls and piers. */
export function elevationInk(
  shape: BridgeShape,
  material: BridgeMaterial,
): THREE.CanvasTexture | null {
  return canvas(elevationOf(shape), (ctx, at) => {
    const rand = mulberry32(11);
    const [a, b] = ends(shape);
    const { crown, half, radius, centre } = shape;
    ctx.strokeStyle = '#ffffff';
    ctx.lineJoin = ctx.lineCap = 'round';
    const line = (width: number, points: Point[]): void => {
      ctx.lineWidth = width;
      trace(ctx, points);
      ctx.stroke();
    };
    const along = (h: (u: number) => number, u0: number, u1: number): Point[] =>
      Array.from({ length: 49 }, (_, i) => {
        const u = u0 + ((u1 - u0) * i) / 48;
        return at(u, h(u));
      });
    const lip = (u: number): number => laneAt(shape, u) + shape.parapet;
    line(5, outline(shape, at));
    line(
      2.5,
      along((u) => lip(u) - 0.14, a + 0.3, b - 0.3),
    );
    line(
      3,
      along((u) => laneAt(shape, u), a + 0.3, b - 0.3),
    );
    line(4, [at(a - 0.6, 0), at(crown - half, 0)]);
    line(4, [at(crown + half, 0), at(b + 0.6, 0)]);
    for (const [u, k] of [
      [a, 1],
      [b, -1],
    ] as const) {
      line(3.5, [at(u + k * 0.3, -BELOW), at(u + k * 0.3, lip(u) + 0.3)]);
      line(3.5, [at(u - 0.3, lip(u) + 0.12), at(u + 0.3, lip(u) + 0.12)]);
    }
    const wing = wingAt(shape);
    for (const u of [crown - wing, crown + wing]) line(2.5, [at(u, 0), at(u, lip(u) - 0.14)]);

    // The arch: abutment faces, then the ring and its voussoirs, the keystone deeper.
    const sweep = Math.asin(half / radius);
    const ring = (r: number, angle: number): Point =>
      at(crown + r * Math.sin(angle), centre + r * Math.cos(angle));
    const arc = (r: number, a0: number, a1: number): Point[] =>
      Array.from({ length: 33 }, (_, i) => ring(r, a0 + ((a1 - a0) * i) / 32));
    for (const k of [-1, 1]) line(4, [at(crown + k * half, -BELOW), ring(radius, k * sweep)]);
    line(4.5, arc(radius, -sweep, sweep));
    line(2.5, arc(radius + FACE_RING, -sweep, sweep));
    const n = material === 'brick' ? 37 : 15;
    if (material === 'brick') line(1.6, arc(radius + FACE_RING / 2, -sweep, sweep));
    const step = (sweep * 2) / n;
    for (let i = 0; i <= n; i++) {
      const angle = -sweep + i * step;
      line(2.5, [ring(radius, angle), ring(radius + FACE_RING, angle)]);
    }
    const k0 = -step / 2;
    line(3.5, [ring(radius, k0), ring(radius + KEYSTONE, k0)]);
    line(3.5, [ring(radius, -k0), ring(radius + KEYSTONE, -k0)]);
    line(3.5, arc(radius + KEYSTONE, k0, -k0));

    // Courses in the walls: fine for brick, larger blocks for stone.
    const course = material === 'brick' ? 0.19 : 0.4;
    const long = material === 'brick' ? 0.34 : 0.7;
    const solid = (u: number, h: number): boolean => {
      // Clear of the opening and of the ring round it.
      const off = Math.abs(u - crown);
      const ringTop = centre + Math.sqrt((radius + KEYSTONE) ** 2 - off * off);
      const arched = off < half + 0.15 && h < ringTop + 0.04;
      return h < laneAt(shape, u) - 0.06 && !arched;
    };
    let row = 0;
    for (let h = course; h < shape.top; h += course, row++) {
      let u = a + 0.45 + (row % 2) * (long / 2);
      while (u < b - 0.45) {
        const len = long * (0.65 + rand() * 0.3);
        if (solid(u, h) && solid(u + len, h)) {
          line(material === 'brick' ? 1.3 : 1.7, [
            at(u, h),
            at(u + len, h + (rand() - 0.5) * 0.02),
          ]);
          line(1.2, [at(u, h), at(u, h - course * 0.8)]);
        }
        u += long;
      }
    }
    // Hatched water under the arch.
    for (let k = 0; k < 4; k++) {
      const h = 0.06 + k * 0.11;
      const w = (shape.channel / 2) * (1 - k * 0.12);
      line(
        1.8,
        along((u) => h + Math.sin(u * 12 + k) * 0.015, -w, w),
      );
    }
  });
}

const COLUMNS = 12;

/**
 * The paper bridge standing across the canal, inked on the face toward +z, its two wings folded
 * forward: in the frame of `createBridgeModel`, x across toward the towpath and y over the water.
 */
export function standingElevation(
  shape: BridgeShape,
  material: BridgeMaterial,
  colours: { ink: THREE.Color; paper: THREE.Color },
): THREE.Group {
  const e = elevationOf(shape);
  const width = e.to - e.from;
  const c = Math.cos(WING_FOLD);
  const s = Math.sin(WING_FOLD);
  const wing = wingAt(shape);
  /** Where the point `u` of the flat paper stands once the wings are folded. */
  const stood = (u: number): { x: number; z: number } => {
    const off = u - shape.crown;
    if (Math.abs(off) <= wing) return { x: u, z: 0 };
    const k = Math.sign(off);
    const past = Math.abs(off) - wing;
    return { x: shape.crown + k * (wing + past * c), z: past * s };
  };
  const edges = [0, ...e.creases, 1];
  const light = [0.82, 1, 0.9];
  const pos: number[] = [];
  const uv: number[] = [];
  const tone: number[] = [];
  const index: number[] = [];
  for (let p = 0; p < 3; p++) {
    const first = pos.length / 3;
    const l = light[p] as number;
    for (let i = 0; i <= COLUMNS; i++) {
      const t =
        (edges[p] as number) + (((edges[p + 1] as number) - (edges[p] as number)) * i) / COLUMNS;
      const q = stood(e.from + t * width);
      pos.push(q.x, -e.below, q.z, q.x, e.height - e.below, q.z);
      uv.push(t, 0, t, 1);
      tone.push(l, l, l, l, l, l);
    }
    for (let i = 0; i < COLUMNS; i++) {
      const a = first + i * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  geo.setIndex(index);
  const paper = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: colours.paper,
      map: elevationPaper(shape),
      alphaTest: 0.5,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  const ink = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      color: colours.ink,
      map: elevationInk(shape, material),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  paper.renderOrder = 8;
  ink.renderOrder = 9;
  const group = new THREE.Group();
  group.add(paper, ink);
  return group;
}
