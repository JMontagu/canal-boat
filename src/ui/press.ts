import type { Game } from '../core/game';
import type { Screen } from './touchInput';

/** A thing in the world that is pressed and released: the canal end's ring, or the wax seal. */
export interface Pressable {
  readonly name: 'ring' | 'seal';
  /** Which one it is now, or null when it cannot be pressed. A press ends when this changes. */
  key(): object | null;
  /** Is the pointer at `s` still on it? */
  on(s: Screen): boolean;
  /** Do what releasing on it does, and say whether it did. */
  act(): boolean;
}

/**
 * The same thing, pressed at `down` while the camera moves it about the screen: the pointer is on
 * it for as long as it stays within `reach` of where it went down (opening AC-22).
 */
export function pressedStill(target: Pressable, down: Screen, reach: number): Pressable {
  return {
    name: target.name,
    key: () => target.key(),
    on: (s) => Math.hypot(s.x - down.x, s.y - down.y) <= reach,
    act: () => target.act(),
  };
}

/** The canal end can be used: a survey can start, or one is in progress to cancel. */
export const endUsable = (game: Game): boolean => game.phase === 'surveying' || game.canSurvey;

/** The canal end's ring: released on, it turns the survey on or off (survey AC-31). */
export function ringPress(game: () => Game, on: (s: Screen) => boolean): Pressable {
  return {
    name: 'ring',
    key: () => (endUsable(game()) ? (game().site.path.end ?? null) : null),
    on,
    act: () => {
      const g = game();
      return g.phase === 'surveying' ? g.cancelSurvey() : g.beginSurvey(g.site.path.end!);
    },
  };
}

/**
 * The wax seal: released on, it approves the placed line, and the crew digs once the wax has gone
 * (survey AC-24).
 */
export function sealPress(game: () => Game, on: (s: Screen) => boolean): Pressable {
  return {
    name: 'seal',
    key: () => game().sealPoint,
    on,
    act: () => game().approveSurvey(game().cfg.survey.sealFade),
  };
}

/**
 * One press, by mouse or finger (survey AC-31 to AC-33). Nothing happens until it is released on
 * what was pressed. It is abandoned, leaving everything as it was, when the pointer slides off,
 * when what was pressed changes or can no longer be used, or when the input calls `abandon` (a
 * second finger, Esc, a right click, an interruption).
 */
export class Press {
  private what: { target: Pressable; key: object } | null = null;

  /** What is held down, or null. */
  get held(): 'ring' | 'seal' | null {
    if (this.what && this.what.target.key() !== this.what.key) this.what = null;
    return this.what?.target.name ?? null;
  }

  /** A press lands at `s`. True if it is on the target, which is now held. */
  start(target: Pressable, s: Screen): boolean {
    const key = target.key();
    this.what = key && target.on(s) ? { target, key } : null;
    return this.what !== null;
  }

  /** The pointer moved to `s`. True while the press is still held. */
  move(s: Screen): boolean {
    if (this.held && !this.what!.target.on(s)) this.abandon();
    return this.what !== null;
  }

  /** The press is let go at `s`: true if that did what the target does. */
  release(s: Screen): boolean {
    const pressed = this.move(s);
    const what = this.what;
    this.what = null;
    return pressed && what !== null && what.target.act();
  }

  abandon(): void {
    this.what = null;
  }
}
