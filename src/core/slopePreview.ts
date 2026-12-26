import { uncovered, type Slope } from './earthworks';
import { onDeck } from './footpath';
import type { Pt } from './heightmap';
import type { PathWorks } from './pathBridges';
import { lineKey } from './pathPreview';
import type { Site } from './site';

const NONE: readonly Slope[] = [];
/** No hachure comes nearer a bridge's drawing than this. */
const DECK_MARGIN = 0.3;

/**
 * The slopes a survey line would need, for the survey to draw: its embankments and cuttings, and
 * the ramps of the bridges the village path would need over them. They are worked out as the ground
 * will be shaped, and only when the line, its path works or the site changes.
 */
export class SlopePreview {
  private key = '';
  private works: PathWorks | null = null;
  private slopes: readonly Slope[] = NONE;

  constructor(private readonly site: Site) {}

  /** The slopes for the line along `points`, with `works` the path works it would need. */
  of(points: readonly Pt[] | null, works: PathWorks | null = null): readonly Slope[] {
    if (!points?.length) {
      this.key = '';
      return (this.slopes = NONE);
    }
    const key = lineKey(points, this.site.revision);
    if (key !== this.key || works !== this.works) {
      this.key = key;
      this.works = works;
      this.slopes = this.plan(points, works);
    }
    return this.slopes;
  }

  private plan(points: readonly Pt[], works: PathWorks | null): Slope[] {
    const { pound, hm, route } = this.site;
    const canal = pound.slopesOf(points, works?.held);
    if (!works) return canal;
    // Nothing is drawn over a bridge or the paper path on a ramp.
    const decks = works.bridges.map(
      (b) =>
        (p: Pt): boolean =>
          onDeck(p, b, DECK_MARGIN),
    );
    return [
      ...uncovered(canal, hm, works.ramps.flat(), decks, route.cfg.canal),
      ...pound.rampSlopesOf(works.ramps, points).filter((s) => !decks.some((on) => on(s.top))),
    ];
  }
}
