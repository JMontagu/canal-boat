import type { Config } from './config';
import { edgeOf } from './earthworks';
import type { Pt } from './heightmap';
import { OUTFLOW_CONNECT, SAMPLE_SPACING } from './mapgen';
import { trackHeight, type TowpathSettings } from './towpath';

/**
 * The last stretch of the towpath, up to the dock's quay: it joins the track to the quay's upstream
 * end with a gentle rise, so there is no gap or step, wherever near the dock the canal's end is.
 */

/** The quay's top over the water, and how far it runs either side of the dock point. */
export const QUAY = { top: 0.46, half: 3.65 } as const;

/** The quay's side of the canal at a dock facing `dir`: a unit vector. */
export const quaySide = (dir: Pt): Pt => ({ x: dir.z, z: -dir.x });

/** The link rises over this far before the quay's end, and runs this far in under it. */
const RUN = 2;
const UNDER = 0.4;
/** A canal joins the dock facing the quay's way if it heads this much the way the outflow leaves. */
const FACING = 0.3;
/** Spacing of the link's points. */
const STEP = 0.25;

/** A point of the link: where the middle of the track runs, and how high. */
export interface LinkPoint extends Pt {
  top: number;
}

/**
 * The link from the towpath of the canal along `samples` to the quay, or nothing if the canal has
 * not joined the dock, or joined it facing so that its towpath is across the water from the quay.
 */
export function quayLink(
  samples: readonly Pt[],
  dock: { pos: Pt; dir: Pt },
  level: number,
  canal: Config['canal'],
  tow: TowpathSettings,
): LinkPoint[] {
  const end = samples[samples.length - 1];
  if (!end || Math.hypot(end.x - dock.pos.x, end.z - dock.pos.z) > OUTFLOW_CONNECT) return [];
  const back = Math.max(0, samples.length - 5);
  const from = samples[back] as Pt;
  const len = Math.hypot(end.x - from.x, end.z - from.z) || 1;
  if (((end.x - from.x) * dock.dir.x + (end.z - from.z) * dock.dir.z) / len < FACING) return [];
  const side = quaySide(dock.dir);
  const middle = edgeOf(canal) + tow.verge + tow.width / 2;
  const along = (p: Pt): number =>
    (p.x - dock.pos.x) * dock.dir.x + (p.z - dock.pos.z) * dock.dir.z;
  const at = (a: number, lat: number): Pt => ({
    x: dock.pos.x + dock.dir.x * a + side.x * lat,
    z: dock.pos.z + dock.dir.z * a + side.z * lat,
  });
  // The last sample from which the track still has room to rise to the quay.
  const rise = -QUAY.half - RUN;
  let i = samples.length - 1;
  while (i > 1 && along(samples[i] as Pt) > rise) i--;
  const p = samples[i] as Pt;
  const q = samples[i - 1] as Pt;
  const h = Math.hypot(p.x - q.x, p.z - q.z) || SAMPLE_SPACING;
  const start = { x: p.x + ((p.z - q.z) / h) * middle, z: p.z - ((p.x - q.x) / h) * middle };
  const low = trackHeight(level - canal.depth, canal, tow);
  const high = level + QUAY.top;
  const foot = at(-QUAY.half, middle);
  const inside = at(-QUAY.half + UNDER, middle);
  return [...leg(start, foot, low, high), ...leg(foot, inside, high, high).slice(1)];
}

/** Points from `a` to `b`, the height easing from `y0` to `y1`. */
function leg(a: Pt, b: Pt, y0: number, y1: number): LinkPoint[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, top: y0 + (y1 - y0) * t };
  });
}
