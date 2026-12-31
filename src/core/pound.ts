import { bridgeSpan } from './bridgeSpan';
import { built } from './buildQueue';
import { groundShare } from './bridgeShape';
import type { CanalPath } from './canal';
import type { Config } from './config';
import {
  canalReach,
  canalSlopes,
  EarthField,
  rampSlopes,
  type Keep,
  type PoundShape,
  type Reach,
  type Slope,
} from './earthworks';
import { FootPath, type PathBridge } from './footpath';
import type { Heightmap, Pt } from './heightmap';
import { behindPath, KeepOut, type KeptPlaces } from './keepOut';
import { partRaised, rampsTo, type Ramp } from './pathRamps';
import { quayLink, type LinkPoint } from './quayLink';
import { planHoldingWalls, type HoldingPost } from './retaining';
import type { Revised } from './revised';

/** Stretches of the village path that stay put. */
type Held = ReadonlyArray<readonly Pt[]>;

/** The settings that shape the ground round a canal. */
const SHAPE_KEYS = ['width', 'depth', 'bankRun', 'maxCutting', 'embankTop', 'embankRun'] as const;
/** The towpath settings that shape the ground; the rest only paint it. */
const TOWPATH_KEYS = ['height', 'width', 'verge', 'minWidth'] as const;

/** How far the ramps of a bridge begun at `t0` have risen: they come in its third beat. */
const rampShare = (t0: number, at: { time: number; takes: number }): number =>
  groundShare(built(t0, at.time, at.takes));

/**
 * One pound: the canal on one water level, and the ground shaped to hold it. The ground is worked
 * out from the land as it first was, the canal's samples and the settings, so taking samples away
 * puts the land back exactly, and a change of settings reshapes the canal already dug.
 */
export class Pound implements Revised {
  /** Goes up when the ground is reshaped for new settings. Digging counts in the canal's own. */
  revision = 0;
  private readonly field: EarthField;
  private shaped: Config['canal'];
  private shapedTowpath: Config['towpath'];

  constructor(
    private readonly hm: Heightmap,
    readonly path: CanalPath,
    /** The water's level. */
    readonly level: number,
    private readonly cfg: Config,
    /** What the map comes with. Its canals' stonework is built to the settings then. */
    private readonly places: KeptPlaces,
    /** The village path, whose bridges need ramps and whose held stretches slopes keep off. */
    private readonly footpath: FootPath = new FootPath([]),
  ) {
    this.field = new EarthField(hm);
    this.shaped = { ...cfg.canal };
    this.shapedTowpath = { ...cfg.towpath };
    this.builtShape = { level, canal: { ...cfg.canal } };
    this.keepOut = new KeepOut(hm, places, this.builtShape);
    this.rebuild();
  }

  private readonly builtShape: PoundShape;
  /** True while the ground carries the towpath's rise to the quay. */
  private linked = false;
  /** What the slopes must keep off. */
  private readonly keepOut: KeepOut;
  /** The ground that the canal's slopes leave as it is. */
  readonly keep: Keep = (p, i, from) => this.keepOut.holds(p, i, from);
  /** Game time the ramps were last raised to, over how long a rise. */
  private raised = { time: 0, takes: 0 };
  /** The path's width when the ground was shaped, which its ramps are as wide as. */
  private pathWidth = 0;
  /** The bridge settings the standing bridges were last sized by. */
  private shapedBridge = '';
  /** The stretches of path that were held when the ground was last worked out. */
  private heldThen: Held = [];
  /** The ramps heaped up in the ground, by the bridge they rise to. */
  private readonly rampsUp = new Map<PathBridge, string>();
  private walls: { runs: HoldingPost[][]; key: string } = { runs: [], key: '' };

  /** The walls that hold the canal's slopes off what must stay, as it is dug now. */
  get holdingWalls(): HoldingPost[][] {
    const key = `${this.path.revision}:${this.revision}`;
    if (key !== this.walls.key) {
      const { samples } = this.path;
      const rims = this.field.held ? this.keepOut.rims(samples, this.shape) : [];
      const runs = planHoldingWalls(this.hm, samples, this.shape, rims, this.keep);
      this.walls = { runs, key };
    }
    return this.walls.runs;
  }

  /** The slopes that digging on along `points` would make. */
  slopesOf(points: readonly Pt[], held: Held = []): Slope[] {
    const { samples } = this.path;
    const all = [...samples, ...points];
    return canalSlopes(this.hm, all, this.shape, samples.length, this.keepWith(held));
  }

  /** How far from its centre line the works of digging on along `points` would reach. */
  reachOf(points: readonly Pt[], held: Held = []): Reach[] {
    const { samples } = this.path;
    const all = [...samples, ...points];
    return canalReach(this.hm, all, this.shape, samples.length, this.keepWith(held));
  }

  /** The slopes down the sides of these ramps, as a survey along `points` would need them. */
  rampSlopesOf(ramps: readonly Ramp[], points: readonly Pt[]): Slope[] {
    const all = [...this.path.samples, ...points];
    return ramps.flatMap((r) => rampSlopes(this.hm, r, all, this.shape));
  }

  /** What the slopes keep off if these stretches of the path are to stay put as well. */
  private keepWith(held: Held): Keep {
    if (held.length === 0) return this.keep;
    const { width } = this.cfg.path;
    return (p, i, from) => this.keep(p, i, from) || held.some((q) => behindPath(p, from, q, width));
  }

  /** The masons raise the ramps of their bridges, to where they stand at `time`. */
  raiseRamps(time: number, takes: number): void {
    const before = this.raised;
    this.raised = { time, takes };
    let moved = false;
    for (const b of this.footpath.bridges) {
      if (rampShare(b.t0, this.raised) === rampShare(b.t0, before)) continue;
      this.addRamps(b, (idx) => this.field.settle(idx));
      moved = true;
    }
    if (moved) this.revision++;
  }

  /** How far the works of the canal already dug reach, from sample `from` on. */
  reachFrom(from: number): Reach[] {
    return canalReach(this.hm, this.path.samples, this.shape, from, this.keep);
  }

  /** Dig the canal on to `p`, and shape the ground there. */
  dig(p: Pt): void {
    this.follow();
    this.path.push(p);
    // Near the dock the towpath's way up to the quay moves with the canal's end.
    if (this.linked || this.link().length > 0) this.rebuild();
    else this.add(this.path.length - 1, (idx) => this.field.settle(idx));
  }

  /** The towpath's rise to the quay, once the canal has joined the dock. */
  private link(): LinkPoint[] {
    const { dock } = this.places;
    if (!dock) return [];
    return quayLink(this.path.samples, dock, this.level, this.cfg.canal, this.cfg.towpath);
  }

  /** Take the last `count` samples away, and put the land back. */
  undig(count: number): void {
    this.path.popMany(count);
    this.rebuild();
  }

  /** Reshape the ground if the settings that shape it have changed. */
  follow(): void {
    const same =
      SHAPE_KEYS.every((k) => this.shaped[k] === this.cfg.canal[k]) &&
      TOWPATH_KEYS.every((k) => this.shapedTowpath[k] === this.cfg.towpath[k]);
    const asBuilt =
      this.pathWidth === this.cfg.path.width &&
      (this.footpath.bridges.length === 0 || this.shapedBridge === JSON.stringify(this.cfg.bridge));
    if (same && asBuilt) return;
    this.reshape();
  }

  /** Work the ground out afresh. */
  reshape(): void {
    this.rebuild();
    this.revision++;
  }

  /** The village path has a new line or new bridges: shape the ground to them, if it must move. */
  followPath(): void {
    if (this.asItIs()) this.refitBridges();
    else this.rebuild();
    this.revision++;
  }

  /**
   * True if working the ground out afresh would leave it as it is: nothing that shapes it has
   * changed since it was last worked out, but for canal dug on and ramps raised, which it follows as
   * they come. A new re-route's own ramps are not up yet, so it is mostly so when one is laid.
   */
  private asItIs(): boolean {
    const { shaped, shapedTowpath, cfg, footpath } = this;
    if (this.linked || this.pathWidth !== cfg.path.width) return false;
    if (this.shapedBridge !== JSON.stringify(cfg.bridge)) return false;
    if (SHAPE_KEYS.some((k) => shaped[k] !== cfg.canal[k])) return false;
    if (TOWPATH_KEYS.some((k) => shapedTowpath[k] !== cfg.towpath[k])) return false;
    const { held } = footpath;
    if (held.length !== this.heldThen.length || held.some((q, i) => q !== this.heldThen[i]))
      return false;
    let up = 0;
    for (const b of footpath.bridges) {
      const share = rampShare(b.t0, this.raised);
      if (share <= 0) continue;
      // Partly raised, a ramp's lower stages are in the ground too.
      if (share < 1 || this.rampsUp.get(b) !== this.rampsKey(b)) return false;
      up++;
    }
    return up === this.rampsUp.size;
  }

  private rampsKey(b: PathBridge): string {
    const { points, bridges } = this.footpath;
    return JSON.stringify(rampsTo(this.hm, b, points, bridges, this.shape, this.cfg));
  }

  private get shape(): PoundShape {
    return { level: this.level, canal: this.shaped, towpath: this.shapedTowpath };
  }

  private rebuild(): void {
    this.shaped = { ...this.cfg.canal };
    this.shapedTowpath = { ...this.cfg.towpath };
    this.field.clear();
    this.rampsUp.clear();
    this.heldThen = this.footpath.held.slice();
    this.pathWidth = this.cfg.path.width;
    this.refitBridges();
    this.keepOut.reset();
    this.keepOut.holdPaths(this.footpath.held, this.pathWidth);
    for (const run of this.places.canals)
      run.forEach((_, i) => this.field.addSample(run, i, this.builtShape));
    this.path.samples.forEach((_, i) => this.add(i));
    for (const b of this.footpath.bridges) this.addRamps(b);
    const link = this.link();
    this.linked = link.length > 0;
    this.field.addLink(link, this.shape);
    for (let idx = 0; idx < this.hm.surface.length; idx++) this.field.settle(idx);
  }

  /**
   * Size and place the standing bridges by the settings as they are: a bridge keeps only which
   * sample it stands over, its way, and how steep its ramps were fitted.
   */
  private refitBridges(): void {
    this.shapedBridge = JSON.stringify(this.cfg.bridge);
    const { hm, path, cfg } = this;
    for (const b of this.footpath.bridges) {
      if (b.i >= path.samples.length) continue;
      const span = bridgeSpan(hm, path.samples, b.i, b.dir, this.shape, cfg.bridge, cfg.towpath);
      Object.assign(b, span, { width: cfg.bridge.width });
    }
  }

  /** Shape the ground for canal sample `i`, which from now on is canal already dug. */
  private add(i: number, touched?: (idx: number) => void): void {
    const { samples } = this.path;
    this.field.addSample(samples, i, this.shape, this.keep, touched);
    const a = samples[Math.max(0, i - 1)] as Pt;
    const b = samples[Math.max(1, i)] ?? a;
    this.keepOut.dug(samples[i] as Pt, i, this.shape, { x: b.z - a.z, z: a.x - b.x });
  }

  /** Heap up the ramps to a bridge, as high as they have been raised. */
  private addRamps(b: PathBridge, touched?: (idx: number) => void): void {
    const share = rampShare(b.t0, this.raised);
    if (share <= 0) return;
    const { points, bridges } = this.footpath;
    if (share >= 1) this.rampsUp.set(b, this.rampsKey(b));
    else this.rampsUp.set(b, '');
    for (const ramp of rampsTo(this.hm, b, points, bridges, this.shape, this.cfg))
      this.field.addRamp(partRaised(this.hm, ramp, share), this.shape, touched, (p) =>
        this.keepOut.fixed(p),
      );
  }
}
