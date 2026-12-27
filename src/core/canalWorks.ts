import { edgeOf, type PoundShape, type Reach } from './earthworks';
import { onDeck, type PathBridge } from './footpath';
import { band, type Shape } from './footprint';
import { NearPolyline } from './geometry';
import { nearestSample, tangentAt } from './pathCrossings';
import type { Pt } from './heightmap';

/** Half the width of the way a path takes from a bridge out through the canal's slopes. */
const LANE = 0.8;

/**
 * The ground the whole canal takes, for the village path to keep off: its cut, and its slopes as
 * far as they reach at each sample.
 */
export class CanalWorks {
  /** From the centre line to the edge of the cut. */
  readonly edge: number;
  private readonly widest: number;
  private readonly line: NearPolyline;
  private readonly slopes: Shape;

  constructor(
    readonly samples: readonly Pt[],
    readonly reach: readonly Reach[],
    readonly shape: PoundShape,
    /** Further than this from the works all counts as clear of them. */
    private readonly near = 3,
  ) {
    this.edge = edgeOf(shape.canal);
    this.widest = reach.reduce((m, r) => Math.max(m, r.left, r.right), this.edge);
    this.line = new NearPolyline(samples as Pt[], this.widest + near);
    this.slopes = band(samples, reach);
  }

  /** How far `p` is beyond the edge of the cut: below 0 in it, Infinity far from it. */
  pastCut(p: Pt): number {
    return this.line.dist(p) - this.edge;
  }

  /**
   * How far `p` is beyond the ground the canal can't give up: the edge of its cut, and on its
   * towpath's side the track at its narrowest.
   */
  pastBank(p: Pt): number {
    const past = this.pastCut(p);
    const tow = this.shape.towpath;
    if (!tow || past === Infinity) return past;
    const k = nearestSample(this.samples, p);
    const t = tangentAt(this.samples, k);
    const s = this.samples[k] as Pt;
    const right = t.x * (p.z - s.z) - t.z * (p.x - s.x) < 0;
    return right ? past - tow.verge - tow.minWidth : past;
  }

  /** How far `p` is beyond the outer edge of the works: below 0 on them, Infinity far off. */
  past(p: Pt): number {
    const d = this.line.dist(p);
    if (d >= this.widest + this.near) return Infinity;
    // Most of a canal has no slopes, and most points are well off it or in its cut.
    if (d <= this.edge || this.widest === this.edge) return d - this.edge;
    return this.slopes.gap(p, this.near);
  }

  /**
   * True if `p` is on the way straight on from an end of the bridge, out through the canal's
   * slopes: the one place off a bridge where the path may cross them, carried on its ramp.
   */
  inLane(p: Pt, b: PathBridge, margin: number): boolean {
    const r = this.reach[b.i];
    const out = Math.max(b.halfSpan, r?.left ?? 0, r?.right ?? 0) + margin;
    return onDeck(p, { at: b.at, dir: b.dir, halfSpan: out, width: LANE * 2 });
  }
}
