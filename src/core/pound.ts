import type { CanalPath } from './canal';
import type { Config } from './config';
import {
  canalReach,
  canalSlopes,
  EarthField,
  setGround,
  type Keep,
  type PoundShape,
  type Reach,
  type Slope,
} from './earthworks';
import type { Heightmap, Pt } from './heightmap';
import { KeepOut, type KeptPlaces } from './keepOut';
import { planHoldingWalls, type HoldingPost } from './retaining';
import type { Revised } from './revised';

/** The settings that shape the ground round a canal. */
const SHAPE_KEYS = ['width', 'depth', 'bankRun', 'maxCutting', 'embankTop', 'embankRun'] as const;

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

  constructor(
    private readonly hm: Heightmap,
    readonly path: CanalPath,
    /** The water's level. */
    readonly level: number,
    private readonly cfg: Config,
    /** What the map comes with. Its canals' stonework is built to the settings then. */
    private readonly places: KeptPlaces,
  ) {
    this.field = new EarthField(hm);
    this.shaped = { ...cfg.canal };
    this.builtShape = { level, canal: { ...cfg.canal } };
    this.keepOut = new KeepOut(hm, places, this.builtShape);
    this.rebuild();
  }

  private readonly builtShape: PoundShape;
  /** What the slopes must keep off. */
  private readonly keepOut: KeepOut;
  private readonly keep: Keep = (p, i) => this.keepOut.holds(p, i);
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
  slopesOf(points: readonly Pt[]): Slope[] {
    const { samples } = this.path;
    const all = [...samples, ...points];
    return canalSlopes(this.hm, all, this.shape, samples.length, this.keep);
  }

  /** How far from its centre line the works of digging on along `points` would reach. */
  reachOf(points: readonly Pt[]): Reach[] {
    const { samples } = this.path;
    return canalReach(this.hm, [...samples, ...points], this.shape, samples.length, this.keep);
  }

  /** How far the works of the canal already dug reach, from sample `from` on. */
  reachFrom(from: number): Reach[] {
    return canalReach(this.hm, this.path.samples, this.shape, from, this.keep);
  }

  /** Dig the canal on to `p`, and shape the ground there. */
  dig(p: Pt): void {
    this.follow();
    this.path.push(p);
    this.add(this.path.length - 1, (idx) => setGround(this.hm, idx, this.field.heightOf(idx)));
  }

  /** Take the last `count` samples away, and put the land back. */
  undig(count: number): void {
    this.path.popMany(count);
    this.rebuild();
  }

  /** Reshape the ground if the settings that shape it have changed. */
  follow(): void {
    if (SHAPE_KEYS.every((k) => this.shaped[k] === this.cfg.canal[k])) return;
    this.rebuild();
    this.revision++;
  }

  private get shape(): PoundShape {
    return { level: this.level, canal: this.shaped };
  }

  private rebuild(): void {
    this.shaped = { ...this.cfg.canal };
    this.field.clear();
    this.keepOut.reset();
    for (const run of this.places.canals)
      run.forEach((_, i) => this.field.addSample(run, i, this.builtShape));
    this.path.samples.forEach((_, i) => this.add(i));
    for (let idx = 0; idx < this.hm.surface.length; idx++)
      setGround(this.hm, idx, this.field.heightOf(idx));
  }

  /** Shape the ground for canal sample `i`, which from now on is canal already dug. */
  private add(i: number, touched?: (idx: number) => void): void {
    const { samples } = this.path;
    this.field.addSample(samples, i, this.shape, this.keep, touched);
    this.keepOut.dug(samples[i] as Pt, i, this.shaped);
  }
}
