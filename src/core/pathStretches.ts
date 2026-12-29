import type { Config } from './config';
import type { Pt } from './heightmap';

/**
 * A stretch of the village path that a re-route changed: an `old` stretch left behind, which
 * fades to a scar, or a `fresh` one the masons lay, which grows from its ends to `meet`. Both run
 * from when the masons begin the line (`start`) until the bridge or item they belong to has risen
 * (`t0` plus the time it takes, which is read from the settings when drawn).
 */
export interface PathStretch {
  kind: 'old' | 'fresh';
  /** The stretch, with the point it shares with the rest of the path at each end. */
  points: readonly Pt[];
  /** Distance along `points` where the two growing ends meet: the bridge's deck. */
  meet: number;
  /** Game time the masons begin the line. */
  start: number;
  /** Game time the bridge, or the masons' item, starts to rise. */
  t0: number;
  /** True if it leads to a bridge, and so ends with its last beat. */
  bridge?: boolean;
}

/** How long what the stretches lead to takes to build, in seconds. */
export interface Takes {
  wall: number;
  bridge: number;
}

export const takesOf = (cfg: Pick<Config, 'canal' | 'bridge'>): Takes => ({
  wall: cfg.canal.wallRise,
  bridge: cfg.bridge.buildTime,
});

/** A line of the path to paint into the ground, with how worn it is (1 is the path itself). */
export interface WornLine {
  points: readonly Pt[];
  strength: number;
  /** A line the path has left. Earth heaped over it hides it. */
  left?: boolean;
}

/** Where a re-route's masons work: a bridge, or the place on the bank they lay a re-route. */
export interface StretchSite {
  at: Pt;
  t0: number;
  bridge?: boolean;
}

const key = (p: Pt): string => `${p.x},${p.z}`;

/** Runs of points in `pts` not found in `other`, each with its neighbouring shared points. */
function runsNotIn(pts: readonly Pt[], other: readonly Pt[]): Pt[][] {
  const known = new Set(other.map(key));
  const runs: Pt[][] = [];
  let i = 0;
  while (i < pts.length) {
    if (known.has(key(pts[i] as Pt))) {
      i++;
      continue;
    }
    let j = i;
    while (j < pts.length && !known.has(key(pts[j] as Pt))) j++;
    runs.push(pts.slice(Math.max(0, i - 1), Math.min(pts.length, j + 1)));
    i = j;
  }
  return runs;
}

const lengths = (pts: readonly Pt[]): number[] => {
  const out = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    out.push((out[i - 1] as number) + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return out;
};

/** The point of `pts` nearest `p`: its index, and its distance. */
function nearest(pts: readonly Pt[], p: Pt): { i: number; d: number } {
  let best = { i: 0, d: Infinity };
  pts.forEach((q, i) => {
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < best.d) best = { i, d };
  });
  return best;
}

/**
 * The stretches a re-route from `before` to `after` changed, each timed by the nearest of the
 * masons' `sites` and by `start`, when the masons begin the line.
 */
export function stretchesOf(
  before: readonly Pt[],
  after: readonly Pt[],
  sites: readonly StretchSite[],
  start: number,
): PathStretch[] {
  if (sites.length === 0) return [];
  const out: PathStretch[] = [];
  const add = (kind: PathStretch['kind'], points: Pt[]): void => {
    let site = sites[0] as StretchSite;
    let near = nearest(points, site.at);
    for (const s of sites) {
      const n = nearest(points, s.at);
      if (n.d < near.d) [site, near] = [s, n];
    }
    const meet = lengths(points)[near.i] as number;
    const { t0, bridge } = site;
    out.push({ kind, points, meet, start: Math.min(start, t0), t0, ...(bridge && { bridge }) });
  };
  for (const run of runsNotIn(after, before)) add('fresh', run);
  for (const run of runsNotIn(before, after)) add('old', run);
  return out;
}

/** How far a stretch has gone at `time`, 0 to 1. */
export function progress(s: PathStretch, time: number, takes: Takes): number {
  const end = s.t0 + Math.max(0.05, s.bridge ? takes.bridge : takes.wall);
  if (time >= end) return 1;
  if (time <= s.start) return 0;
  return (time - s.start) / (end - s.start);
}

/** The part of `pts` from distance `a` to `b` along it. */
function between(pts: readonly Pt[], a: number, b: number): Pt[] {
  const len = lengths(pts);
  const at = (d: number): Pt => {
    let i = 1;
    while (i < pts.length - 1 && (len[i] as number) < d) i++;
    const p = pts[i - 1] as Pt;
    const q = pts[i] as Pt;
    const span = (len[i] as number) - (len[i - 1] as number) || 1;
    const t = Math.max(0, Math.min(1, (d - (len[i - 1] as number)) / span));
    return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t };
  };
  if (b - a <= 1e-6) return [];
  const mid = pts.filter((_, i) => (len[i] as number) > a && (len[i] as number) < b);
  return [at(a), ...mid, at(b)];
}

/**
 * The village path as it shows on the ground at `time`: its line, less what the masons have not
 * yet laid, and the old stretches fading to scars `scar` as worn as the path.
 */
export function wornLines(
  line: readonly Pt[],
  stretches: readonly PathStretch[],
  time: number,
  takes: Takes,
  scar: number,
): WornLine[] {
  const out: WornLine[] = [];
  // Points of fresh stretches still being laid, which the path is not yet drawn through.
  const unlaid = new Set<string>();
  for (const s of stretches) {
    const g = progress(s, time, takes);
    if (s.kind === 'old') {
      const strength = 1 + (scar - 1) * g;
      if (strength > 0) out.push({ points: s.points, strength, left: true });
      continue;
    }
    if (g >= 1) continue;
    for (const p of s.points.slice(1, -1)) unlaid.add(key(p));
    const total = lengths(s.points).at(-1) as number;
    for (const part of [
      between(s.points, 0, g * s.meet),
      between(s.points, total - g * (total - s.meet), total),
    ])
      if (part.length > 1) out.push({ points: part, strength: 1 });
  }
  let piece: Pt[] = [];
  const flush = (): void => {
    if (piece.length > 1) out.unshift({ points: piece, strength: 1 });
    piece = [];
  };
  for (const p of line) {
    if (unlaid.has(key(p))) {
      flush();
      continue;
    }
    piece.push(p);
  }
  flush();
  return out;
}

/** True while any stretch is still being laid or fading at `time`. */
export function stretchesMoving(
  stretches: readonly PathStretch[],
  time: number,
  takes: Takes,
): boolean {
  return stretches.some((s) => progress(s, time, takes) < 1);
}
