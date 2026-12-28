import type { Config } from './config';

/**
 * The towpath's cross-section, on the one bank that has it: a narrow strip sloping up from the
 * water's edge, then a level track one height above the water, then the land, banked or cut to
 * meet it. Distances are from the canal's centre line.
 *
 * The bank is the canal's `right` in the earthworks' sense, the one the dock's quay stands on for
 * a canal that arrives facing the way the outflow leaves.
 */
export type TowpathSettings = Config['towpath'];

type Canal = Config['canal'];

/** Marks ground with no towpath by it, in the heightmap's `towpath` array. */
export const NO_TOWPATH = 99;

/** How far past the track the ground still records where it lies across the towpath. */
export const PAINT_PAST = 1.5;

/** From the centre line to the track's far edge, where the water's edge is `edge` from it. */
export const trackFar = (edge: number, tow: TowpathSettings): number =>
  edge + tow.verge + tow.width;

/** Where `d` from the centre line lies across the track: 0 at its near edge, 1 at its far one. */
export const acrossTrack = (d: number, edge: number, tow: TowpathSettings): number =>
  (d - edge - tow.verge) / tow.width;

/** The track's height over a bed at `bed`, so it climbs where the bed does. */
export const trackHeight = (bed: number, canal: Canal, tow: TowpathSettings): number =>
  bed + canal.depth + tow.height;

/**
 * The height of the cut `d` from the centre line, past the water's edge: up the verge from the
 * water, level along the track, then the cutting's bank from its far edge.
 */
export function towpathCut(
  d: number,
  edge: number,
  bed: number,
  canal: Canal,
  tow: TowpathSettings,
): number {
  const top = trackHeight(bed, canal, tow);
  if (d < edge + tow.verge) return bed + canal.depth + (tow.height * (d - edge)) / tow.verge;
  return top + Math.max(0, d - trackFar(edge, tow)) / canal.bankRun;
}

/** How far the least track a pinched towpath may have reaches from the canal's centre line. */
export const leastReach = (edge: number, tow: TowpathSettings): number =>
  edge + tow.verge + tow.minWidth;
