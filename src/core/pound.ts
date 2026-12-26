import type { CanalPath } from './canal';
import type { Config } from './config';
import { EarthField, setGround, type PoundShape } from './earthworks';
import type { Heightmap, Pt } from './heightmap';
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
    /** The canals that come with the map, whose stonework is built to the settings then. */
    private readonly built: ReadonlyArray<readonly Pt[]>,
  ) {
    this.field = new EarthField(hm);
    this.shaped = { ...cfg.canal };
    this.builtShape = { level, canal: { ...cfg.canal } };
    this.rebuild();
  }

  private readonly builtShape: PoundShape;

  /** Dig the canal on to `p`, and shape the ground there. */
  dig(p: Pt): void {
    this.follow();
    this.path.push(p);
    this.field.addSample(this.path.samples, this.path.length - 1, this.shape, (idx) =>
      setGround(this.hm, idx, this.field.heightOf(idx)),
    );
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
    for (const run of this.built)
      run.forEach((_, i) => this.field.addSample(run, i, this.builtShape));
    const { samples } = this.path;
    samples.forEach((_, i) => this.field.addSample(samples, i, this.shape));
    for (let idx = 0; idx < this.hm.surface.length; idx++)
      setGround(this.hm, idx, this.field.heightOf(idx));
  }
}
