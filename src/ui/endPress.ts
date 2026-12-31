import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import type { Screen } from './touchInput';

/** The canal end can be used: a survey can start, or one is in progress to cancel. */
export const endUsable = (game: Game): boolean => game.phase === 'surveying' || game.canSurvey;

/**
 * One press on the canal end's ring, by mouse or finger (survey AC-31, AC-32). Nothing happens
 * until it is released on the ring, which turns the survey on or off. It is abandoned, leaving the
 * survey as it was, when the pointer slides off, when the end can no longer be used, or when the
 * input calls `abandon` (a second finger, Esc, a right click, an interruption).
 */
export class EndPress {
  /** The end as it was when the press began, or null when nothing is pressed. */
  private end: Pt | null = null;

  constructor(
    private readonly game: () => Game,
    /** Is this point on screen on the ring? */
    private readonly onRing: (s: Screen) => boolean,
  ) {}

  /** A press is held on the ring. */
  get held(): boolean {
    const game = this.game();
    if (this.end && (!endUsable(game) || game.site.path.end !== this.end)) this.end = null;
    return this.end !== null;
  }

  /** A press lands at `s`. True if it is on a ring that can be used, and is now held. */
  start(s: Screen): boolean {
    const game = this.game();
    const end = game.site.path.end;
    this.end = end && endUsable(game) && this.onRing(s) ? end : null;
    return this.end !== null;
  }

  /** The pointer moved to `s`. True while the press is still held. */
  move(s: Screen): boolean {
    if (this.held && !this.onRing(s)) this.abandon();
    return this.held;
  }

  /** The press is let go at `s`: true if that turned the survey on or off. */
  release(s: Screen): boolean {
    const pressed = this.move(s);
    const end = this.end;
    this.end = null;
    if (!pressed || !end) return false;
    const game = this.game();
    return game.phase === 'surveying' ? game.cancelSurvey() : game.beginSurvey(end);
  }

  abandon(): void {
    this.end = null;
  }
}
