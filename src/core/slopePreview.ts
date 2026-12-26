import type { Slope } from './earthworks';
import type { Pt } from './heightmap';
import { lineKey } from './pathPreview';
import type { Site } from './site';

const NONE: readonly Slope[] = [];

/**
 * The slopes of the embankments and cuttings a survey line would need, for the survey to draw. They
 * are worked out as the ground will be shaped, and only when the line or the site changes.
 */
export class SlopePreview {
  private key = '';
  private slopes: readonly Slope[] = NONE;

  constructor(private readonly site: Site) {}

  of(points: readonly Pt[] | null): readonly Slope[] {
    if (!points?.length) {
      this.key = '';
      return (this.slopes = NONE);
    }
    const key = lineKey(points, this.site.revision);
    if (key !== this.key) {
      this.key = key;
      this.slopes = this.site.pound.slopesOf(points);
    }
    return this.slopes;
  }
}
