import type { Pt } from './heightmap';

/** A stone arch bridge that carries the village path over the dug canal. */
export interface PathBridge {
  /** The canal sample it stands over. */
  i: number;
  /** Where it stands, on the canal's centre line. */
  at: Pt;
  /** The way the canal runs under it, a unit vector. The deck is at right angles to it. */
  dir: Pt;
  /** From the centre line to the end of each abutment. */
  halfSpan: number;
  /** Along the canal. */
  width: number;
  /** Water level under it, where its arch springs from. */
  level: number;
  /** Game time it starts to rise. */
  t0: number;
}

/**
 * The village path as it is now: its centreline, which the canal's bridges re-route, and the
 * bridges themselves. `version` goes up with every change, so views know when to redraw.
 */
export class FootPath {
  points: Pt[];
  readonly bridges: PathBridge[] = [];
  version = 0;

  constructor(points: readonly Pt[]) {
    this.points = points.map((p) => ({ ...p }));
  }
}

/** The bridge's deck ends, on the side `side` (+1 left of the canal's way) and the other. */
export function deckEnds(b: Pick<PathBridge, 'at' | 'dir' | 'halfSpan'>, side: 1 | -1): [Pt, Pt] {
  const nx = -b.dir.z * side * b.halfSpan;
  const nz = b.dir.x * side * b.halfSpan;
  return [
    { x: b.at.x + nx, z: b.at.z + nz },
    { x: b.at.x - nx, z: b.at.z - nz },
  ];
}

/** True if `p` is on the bridge's deck, or within `margin` of it. */
export function onDeck(
  p: Pt,
  b: Pick<PathBridge, 'at' | 'dir' | 'halfSpan' | 'width'>,
  margin = 0,
): boolean {
  const dx = p.x - b.at.x;
  const dz = p.z - b.at.z;
  const along = dx * b.dir.x + dz * b.dir.z;
  const across = -dx * b.dir.z + dz * b.dir.x;
  return Math.abs(along) <= b.width / 2 + margin && Math.abs(across) <= b.halfSpan + margin;
}

/**
 * True if `p` is on the line the path takes over the bridge: across the canal along the deck's
 * centre line, within `tolerance`. Elsewhere on the deck's footprint is not crossing the bridge.
 */
export function onDeckLine(
  p: Pt,
  b: Pick<PathBridge, 'at' | 'dir' | 'halfSpan'>,
  tolerance = 0.3,
): boolean {
  const dx = p.x - b.at.x;
  const dz = p.z - b.at.z;
  const along = dx * b.dir.x + dz * b.dir.z;
  const across = -dx * b.dir.z + dz * b.dir.x;
  return Math.abs(along) <= tolerance && Math.abs(across) <= b.halfSpan + tolerance;
}
