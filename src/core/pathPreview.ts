import type { Config } from './config';
import type { Heap } from './earthworks';
import type { PathBridge } from './footpath';
import type { Pt } from './heightmap';
import { pathAround, planPathWorks, type PathWorks } from './pathBridges';
import type { Site } from './site';

/**
 * What the village path would need if a survey line along `points` were dug now: its bridges and
 * re-routes, planned as the masons will plan them but with nothing changed. Null when the line
 * leaves the path alone, or there is no path.
 */
export function previewPathWorks(site: Site, cfg: Config, points: readonly Pt[]): PathWorks | null {
  if (!site.map.path || points.length === 0) return null;
  const from = site.path.length;
  const samples = [...site.path.samples, ...points];
  return planPathWorks(
    site.footpath,
    samples,
    from,
    samples.length,
    cfg,
    site.map.H,
    pathAround(site.map),
    site.pound.keep,
  );
}

/** What a survey line would do to the village path, as the survey draws it. */
export interface PathSketch {
  /** The bridges it would need. */
  bridges: PathBridge[];
  /** Each new stretch of path, joined at both ends to the path as it is. */
  stretches: Pt[][];
  /**
   * The earth ramps that carry the path up to bridges on an embankment. Given, the drawings stand
   * and lie at the heights they will be built.
   */
  ramps?: readonly Heap[];
}

const ptKey = (p: Pt): string => `${Math.round(p.x * 1000)},${Math.round(p.z * 1000)}`;

/**
 * The stretches of `after` that are not on `before`: each run of new points, with the old point
 * either side it joins, so the stretch meets the path as it is.
 */
export function newStretches(before: readonly Pt[], after: readonly Pt[]): Pt[][] {
  const old = new Set(before.map(ptKey));
  const out: Pt[][] = [];
  let i = 0;
  while (i < after.length) {
    if (old.has(ptKey(after[i] as Pt))) {
      i++;
      continue;
    }
    const start = Math.max(0, i - 1);
    while (i < after.length && !old.has(ptKey(after[i] as Pt))) i++;
    out.push(after.slice(start, Math.min(after.length, i + 1)).map((p) => ({ ...p })));
  }
  return out;
}

/**
 * The stretches of path a survey draws as paper strips: the new ones, and the old line where it is
 * to be carried on a ramp.
 */
export function stripsOf(before: readonly Pt[], works: PathWorks): Pt[][] {
  const fresh = newStretches(before, works.points);
  const laid = new Set(fresh.flat().map(ptKey));
  for (const ramp of works.ramps) {
    const strip = works.points.filter((p) =>
      ramp.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 0.6),
    );
    if (strip.length > 1 && !strip.every((p) => laid.has(ptKey(p)))) fresh.push(strip);
  }
  return fresh;
}

/** A key for a line: its length and every point, so a line aimed elsewhere is planned afresh. */
export function lineKey(points: readonly Pt[], version: number): string {
  let h = 0;
  for (const p of points)
    h = (Math.imul(h, 31) + Math.round(p.x * 64) * 7 + Math.round(p.z * 64)) | 0;
  return `${version}:${points.length}:${h}`;
}

/**
 * The survey's preview of the path works, planned once per line aimed, and at most once every
 * `survey.previewEvery` seconds: the survey is re-aimed every time the cursor moves, and a plan
 * can take a good part of a frame. Until the next plan the last one stands.
 */
export class PathPreview {
  private key = '';
  private sketch: PathSketch | null = null;
  private plannedWorks: PathWorks | null = null;
  private planned = -Infinity;

  constructor(
    private readonly site: Site,
    private readonly cfg: Config,
  ) {}

  /**
   * What the line along `points` would do to the path, at game time `time`. Null for no line, or
   * one that leaves the path alone.
   */
  of(points: readonly Pt[] | null, time: number): PathSketch | null {
    if (!points) {
      this.key = '';
      this.sketch = null;
      this.plannedWorks = null;
      this.planned = -Infinity;
      return null;
    }
    const key = lineKey(points, this.site.revision);
    if (key !== this.key && time - this.planned >= this.cfg.survey.previewEvery) {
      this.key = key;
      this.planned = time;
      const works = previewPathWorks(this.site, this.cfg, points);
      this.plannedWorks = works;
      this.sketch = works && {
        bridges: works.bridges,
        stretches: stripsOf(this.site.footpath.points, works),
        ramps: works.ramps.flat(),
      };
    }
    return this.sketch;
  }

  /** The works behind the last sketch, as the masons would plan them. Null with no sketch. */
  get works(): PathWorks | null {
    return this.plannedWorks;
  }
}
