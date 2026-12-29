import type { Config } from './config';

/**
 * The shape of a humpback bridge (specs/systems/bridges.md), worked out from the settings and the
 * land at its ends. Cross-section coordinates: `u` runs across the canal from its centre line,
 * positive toward the towpath, and heights are over the water.
 */
export interface BridgeSettings {
  /** Along the canal. */
  width: number;
  /** The water's width in the bridge hole. */
  channel: number;
  /** The towpath's width under the arch, never less than `towpath.minWidth`. */
  towpath: number;
  /** Least height of the arch over the towpath. */
  headroom: number;
  /** The masonry's length on level land, end to end. */
  length: number;
  /** The slope of the hump and its ramps where there is room. */
  grade: number;
  /** The parapet over the lane. */
  parapet: number;
}

/** The spec's starting values (bridges, Tuning), until they join the config with the world. */
export const BRIDGE_DEFAULTS: BridgeSettings = {
  width: 3.2,
  channel: 3,
  towpath: 1.2,
  headroom: 1.6,
  length: 9,
  grade: 0.33,
  parapet: 0.7,
};

type Towpath = Config['towpath'];

/** The arch: a segment of a circle rising this much over its springing. */
const RISE = 0.5;
/** The voussoirs' depth. The keystone is a little deeper. */
export const RING = 0.18;
export const KEYSTONE = 0.22;
/** The lane over the crown of the intrados. */
const COVER = 0.25;
/** How far from the crown the lane rounds off before it runs straight. */
const CROWN_RUN = 1.2;
/** The towpath ledge sits this far out from the abutment's face, to the masonry behind it. */
export const ABUTMENT = 0.6;
/** How far along the canal the banks take to ease into the pinch, and out of it. */
export const PINCH_EASE = 3.5;

export interface BridgeEnd {
  /** From the crown to the end of the masonry. */
  reach: number;
  /** The land's height over the water there: 0 on level land. */
  land: number;
  /** How steep the lane comes down (or goes up) to it. */
  slope: number;
}

export interface BridgeShape {
  /** Where the crown and the arch stand, toward the towpath's side. */
  crown: number;
  /** Half the arch's clear span. */
  half: number;
  springing: number;
  /** The arch's radius, and the height of its circle's centre. */
  radius: number;
  centre: number;
  /** The width of the towpath under it, and of the water. */
  towpath: number;
  channel: number;
  width: number;
  parapet: number;
  /** The lane's height at the crown. */
  top: number;
  /** The end on the offside, and on the towpath's side. */
  ends: [BridgeEnd, BridgeEnd];
}

export interface BridgeLand {
  /** The land's height over the water at each end of the masonry. */
  land?: [number, number];
  /** From the crown to each end of the masonry, longer over a cutting. */
  reach?: [number, number];
  /** How far the whole bridge is lifted over a climbing bed. */
  lift?: number;
}

export function bridgeShape(
  s: BridgeSettings,
  tow: Pick<Towpath, 'height' | 'minWidth'>,
  { land = [0, 0], reach, lift = 0 }: BridgeLand = {},
): BridgeShape {
  const towpath = Math.max(s.towpath, tow.minWidth);
  const half = (s.channel + towpath) / 2;
  const springing = tow.height + s.headroom + lift;
  const radius = (half * half + RISE * RISE) / (2 * RISE);
  const flat = springing + RISE + COVER;
  const lands = land.map((e) => e + lift) as [number, number];
  // The crown is never below the land it crosses, unless one end stands higher.
  const top = Math.max(flat, Math.min(...lands));
  const ends = lands.map((e, k) => {
    const r = reach?.[k] ?? s.length / 2;
    const slope = e > top ? (e - top) / r : Math.min(s.grade, (top - e) / (r - CROWN_RUN / 2));
    return { reach: r, land: e, slope };
  }) as [BridgeEnd, BridgeEnd];
  return {
    crown: towpath / 2,
    half,
    springing,
    radius,
    centre: springing + RISE - radius,
    towpath,
    channel: s.channel,
    width: s.width,
    parapet: s.parapet,
    top,
    ends,
  };
}

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * The lane's height at `u`: a rounded crown, then one even slope down to each end and on past it,
 * or, to an end whose land is higher than the crown, a climb up on to it.
 */
export function laneAt(shape: BridgeShape, u: number): number {
  const off = u - shape.crown;
  const d = Math.abs(off);
  const end = shape.ends[off < 0 ? 0 : 1];
  if (end.land > shape.top) return shape.top + (end.land - shape.top) * ease(d / end.reach);
  const s = end.slope;
  if (d <= CROWN_RUN) return shape.top - (s * d * d) / (2 * CROWN_RUN);
  return shape.top + (s * CROWN_RUN) / 2 - s * d;
}

/** The height of the arch's underside at `u`, or -Infinity outside the arch's span. */
export function soffitAt(shape: BridgeShape, u: number): number {
  const d = u - shape.crown;
  if (Math.abs(d) > shape.half) return -Infinity;
  return shape.centre + Math.sqrt(shape.radius ** 2 - d * d);
}

export interface Pinch {
  /** The water's edge on the offside (negative) and on the towpath's side. */
  offside: number;
  near: number;
  /** The towpath's inner and outer edges. */
  inner: number;
  outer: number;
}

/**
 * The banks `z` along the canal from the middle of a bridge: the channel narrows from the canal's
 * own water, `edge` either side, to the bridge hole, and the towpath swings in with its bank.
 */
export function pinchAt(
  shape: BridgeShape,
  z: number,
  edge: number,
  tow: Pick<Towpath, 'verge' | 'width'>,
): Pinch {
  const t = ease(1 - (Math.abs(z) - shape.width / 2) / PINCH_EASE);
  const hole = shape.channel / 2;
  const lerp = (a: number, b: number): number => a + (b - a) * t;
  return {
    offside: -lerp(edge, hole),
    near: lerp(edge, hole),
    inner: lerp(edge + tow.verge, hole),
    outer: lerp(edge + tow.verge + tow.width, hole + shape.towpath),
  };
}
