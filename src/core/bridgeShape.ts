import { mulberry32 } from './noise';
import type { Config } from './config';

/**
 * The shape of a humpback bridge (specs/systems/bridges.md), worked out from the settings and the
 * land at its ends. Cross-section coordinates: `u` runs across the canal from its centre line,
 * positive toward the towpath, and heights are over the water.
 */

/** The settings that give the bridge its shape. */
export type BridgeSettings = Config['bridge'];

/** What a bridge is built of. All of a map's bridges are of one. */
export type BridgeMaterial = 'brick' | 'stone';

/** The material for the map of this seed: brick on a `brickShare` of seeds, else stone. */
export const bridgeMaterial = (seed: number, brickShare: number): BridgeMaterial =>
  mulberry32(seed * 4099 + 17)() < brickShare ? 'brick' : 'stone';

type Towpath = Config['towpath'];

/** The arch: a segment of a circle rising this much over its springing. */
const RISE = 0.5;
/** The voussoirs' depth. The keystone is a little deeper. */
export const RING = 0.125;
/** The depth of the ring of stones that stands proud on each face of the arch, and its keystone. */
export const FACE_RING = 0.34;
export const KEYSTONE = 0.46;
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

/**
 * How far the earth ramps and the pinched banks have come, when the bridge is `t` built: they rise
 * at the end of the third beat.
 */
export const groundShare = (t: number): number => Math.min(1, Math.max(0, (t * 3 - 2.45) / 0.55));

/** How far from the crown the wing walls begin, and how far each splays out by its end. */
export const WING = 2.4;
export const SPLAY = 0.6;

/** Where the wings of a bridge of this shape begin: beyond the arch, however wide it is. */
export const wingAt = (shape: Pick<BridgeShape, 'half'>): number =>
  Math.max(WING, shape.half + 0.3);

/** The shape of the bridge standing as `b` says: its masonry's ends, their land and its width. */
export function shapeOver(
  b: { halfSpan: number; width: number; ends?: { left: number; right: number } },
  bridge: BridgeSettings,
  towpath: Parameters<typeof bridgeShape>[1],
): BridgeShape {
  const { left = 0, right = 0 } = b.ends ?? {};
  const reach: [number, number] = [b.halfSpan, b.halfSpan];
  const shape = bridgeShape(bridge, towpath, { reach, land: [left, right] });
  return { ...shape, width: b.width };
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
