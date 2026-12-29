import type { Pt } from './heightmap';
import type { PathStretch } from './pathStretches';
import type { Revised } from './revised';

/** A number for each end of a bridge's deck, to the left and right of the way the canal runs. */
export interface DeckEnds {
  left: number;
  right: number;
}

/** A humpback bridge that carries the village path over the dug canal. */
export interface PathBridge {
  /** The canal sample it stands over. */
  i: number;
  /** Where it stands: the crown of its arch, a little to the towpath's side of the canal. */
  at: Pt;
  /** The way the canal runs under it, a unit vector. The deck is at right angles to it. */
  dir: Pt;
  /** From there to each end of its masonry. */
  halfSpan: number;
  /** Along the canal. */
  width: number;
  /**
   * Heights of the land over the water where its deck ends, to the left and right of the canal's
   * way: above 0 over a cutting. None on level ground.
   */
  ends?: DeckEnds;
  /** How steep each ramp is, as a multiple of `bridge.grade`, never past `bridge.maxGrade`. */
  steep?: DeckEnds;
  /** Water level under it, where its arch springs from. */
  level: number;
  /** Game time it starts to rise. */
  t0: number;
}

/**
 * The village path as it is now: its centreline, which the canal's bridges re-route, the bridges
 * themselves, and the stretches the re-routes changed (old ones left as scars, fresh ones laid by
 * the masons). `revision` goes up with every change.
 */
export class FootPath implements Revised {
  private line: readonly Pt[];
  private readonly built: PathBridge[] = [];
  private readonly relaid: PathStretch[] = [];
  private readonly put: Array<readonly Pt[]> = [];
  private rev = 0;

  constructor(points: readonly Pt[]) {
    this.line = points.map((p) => ({ ...p }));
  }

  get revision(): number {
    return this.rev;
  }

  get points(): readonly Pt[] {
    return this.line;
  }

  get bridges(): readonly PathBridge[] {
    return this.built;
  }

  /** Every stretch a re-route has changed, oldest first. */
  get stretches(): readonly PathStretch[] {
    return this.relaid;
  }

  /**
   * Stretches that a canal's slope would reach, but that have no other way to go: they stay put,
   * and the slope is held off them by a wall.
   */
  get held(): ReadonlyArray<readonly Pt[]> {
    return this.put;
  }

  hold(stretches: ReadonlyArray<readonly Pt[]>): void {
    this.put.push(...stretches);
    this.rev++;
  }

  /** Let go of the last `count` stretches held. */
  release(count: number): void {
    this.put.length = Math.max(0, this.put.length - count);
    this.rev++;
  }

  /** The path now runs along `points`; `stretches` are the ones this re-route changed. */
  reroute(points: readonly Pt[], stretches: readonly PathStretch[] = []): void {
    this.line = points;
    this.relaid.push(...stretches);
    this.rev++;
  }

  /** Undo a re-route: the path runs along `points` again, less the last `count` stretches. */
  unroute(points: readonly Pt[], count: number): void {
    this.line = points;
    this.relaid.length = Math.max(0, this.relaid.length - count);
    this.rev++;
  }

  addBridges(bridges: PathBridge[]): void {
    this.built.push(...bridges);
    this.rev++;
  }

  /** Take the last `count` bridges away. */
  removeBridges(count: number): void {
    this.built.length = Math.max(0, this.built.length - count);
    this.rev++;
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
