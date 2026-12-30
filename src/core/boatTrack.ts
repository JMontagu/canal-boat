import { dist } from './geometry';
import type { Pt } from './heightmap';
import { SAMPLE_SPACING } from './mapgen';

/** The line the boat's middle follows past the dock: canal samples, rounded off at the corner. */
export interface BoatTrack {
  points: Pt[];
  /** Index in `points` of the dock. */
  dock: number;
}

/** The widest the boat turns into the outflow. */
const RADIUS = 6.5;
/** The farthest it swings out from the line it came in on, toward the outside of the corner. */
const SWING = 2.1;
/** The length over which it eases out to that swing, before the turn. */
const EASE_OVER = 6;

/** The direction the canal arrives in, measured a little back from its end. */
function approach(dug: readonly Pt[], otherwise: Pt): Pt {
  const back = (length: number): Pt => {
    let i = dug.length - 1;
    for (let gone = 0; i > 0 && gone < length; i--) gone += dist(dug[i] as Pt, dug[i - 1] as Pt);
    return dug[i] as Pt;
  };
  const [from, to] = [back(10), back(3)];
  const len = dist(from, to);
  return len > 1e-6 ? { x: (to.x - from.x) / len, z: (to.z - from.z) / len } : otherwise;
}

/**
 * The boat's way from the dug canal `dug` into the outflow canal at the dock. Where the two meet
 * at an angle it steers wide: it eases toward the outside of the corner, then turns in one arc
 * that ends on the outflow's middle at the dock. So it keeps off the quay and the stone lining
 * where there is room, and its heading never jumps.
 */
export function boatTrack(
  dug: readonly Pt[],
  outflow: readonly Pt[],
  dock: { pos: Pt; dir: Pt },
): BoatTrack {
  const { pos, dir: out } = dock;
  const way = approach(dug, out);
  const turn = Math.atan2(way.x * out.z - way.z * out.x, way.x * out.x + way.z * out.z);
  const side = turn < 0 ? -1 : 1;
  const angle = Math.abs(turn);
  const radius = angle < 1e-3 ? RADIUS : Math.min(RADIUS, SWING / (1 - Math.cos(angle)));
  /** `v` turned a right angle toward the inside of the corner. */
  const inward = (v: Pt): Pt => ({ x: -side * v.z, z: side * v.x });
  const n = inward(out);
  const center = { x: pos.x + n.x * radius, z: pos.z + n.z * radius };
  /** The point of the turn where the boat heads `v`. */
  const onArc = (v: Pt): Pt => {
    const m = inward(v);
    return { x: center.x - m.x * radius, z: center.z - m.z * radius };
  };
  /** How far back `p` is from the dock, along the way in. */
  const backOf = (p: Pt): number => (pos.x - p.x) * way.x + (pos.z - p.z) * way.z;

  const start = onArc(way);
  const turnAt = backOf(start);
  let first = dug.length;
  while (first > 0 && backOf(dug[first - 1] as Pt) < turnAt + EASE_OVER) first--;
  const points: Pt[] = dug.slice(0, first);
  for (const p of dug.slice(first)) {
    const back = backOf(p);
    if (back <= turnAt) continue;
    const t = Math.min(1, (turnAt + EASE_OVER - back) / EASE_OVER);
    const eased = t * t * t * (t * (6 * t - 15) + 10);
    const line = { x: start.x + way.x * (turnAt - back), z: start.z + way.z * (turnAt - back) };
    points.push({ x: p.x + (line.x - p.x) * eased, z: p.z + (line.z - p.z) * eased });
  }
  points.push(start);
  const steps = Math.max(1, Math.ceil((radius * angle) / SAMPLE_SPACING));
  for (let k = 1; k <= steps; k++) {
    const left = side * angle * (1 - k / steps);
    const [c, s] = [Math.cos(-left), Math.sin(-left)];
    points.push(onArc({ x: out.x * c - out.z * s, z: out.x * s + out.z * c }));
  }
  const at = points.length - 1;
  points.push(
    ...outflow.filter((p) => (p.x - pos.x) * out.x + (p.z - pos.z) * out.z > SAMPLE_SPACING / 2),
  );
  return { points, dock: at };
}
