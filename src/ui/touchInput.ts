import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import { EndPress } from './endPress';

/** A point on screen, in CSS pixels from the canvas's top left. */
export interface Screen {
  x: number;
  y: number;
}

/** What touch input needs from the screen, the world and the camera. */
export interface TouchHost {
  /** The ground under a point on screen, or null for sky. */
  ground(s: Screen): Pt | null;
  /** Where a map point is on screen, or null when it is not in view. */
  screen(p: Pt): Screen | null;
  /** Where the canal end's ring is at rest on screen, or null when it is not in view. */
  ring(): Screen | null;
  /** Is the lock or the boat under this point on screen? */
  hitsLockOrBoat(s: Screen): boolean;
  /** One finger moved: the land under it follows it. */
  drag(from: Screen, to: Screen): void;
  /** Two fingers moved: zoom, turn and, once `panning`, pan. */
  twoFinger(pa: Screen, pb: Screen, na: Screen, nb: Screen, panning: boolean): void;
  /** Something moved: show the contours for a while. */
  poke(): void;
}

/** One finger on the screen, from when it lands until it lifts or a second finger lands. */
interface OneTouch {
  id: number;
  start: Screen;
  startTime: number;
  /** Where the finger was when last acted on. */
  last: Screen;
  /** It has moved further than a tap can, and slides. */
  sliding: boolean;
  /** It is holding down the canal end's ring. */
  pressing: boolean;
  /** Where the line was aimed before this touch, to put it back if it becomes a camera gesture. */
  aimBefore: Pt | null;
}

/**
 * Touch input for planning (survey AC-10 to AC-16, AC-20, AC-31, AC-32; camera-and-controls AC-7
 * to AC-10). Pressing and releasing the canal end's ring picks it up, and again puts it down;
 * while it is held, one finger aims the line, sliding with the target held above the fingertip or
 * tapping it into place; a tap on the target stake approves the line. Not holding the end, one
 * finger pans and a tap on the lock or boat works the weir. Two fingers always move the camera. The settings are read at
 * each touch, so a live change takes effect on the next one.
 */
export class TouchInput {
  private readonly fingers = new Map<number, Screen>();
  private touch: OneTouch | null = null;
  /** Two fingers are moving the camera, until every finger has lifted. */
  private camera = false;
  private cameraStart: Screen = { x: 0, y: 0 };
  private cameraPanning = false;
  /** The canal end was picked up by touch. */
  private holding = false;
  /** Where the held line was last aimed, or null before the finger first aims it. */
  private aimedAt: Pt | null = null;

  private readonly press: EndPress;

  constructor(
    private readonly game: () => Game,
    private readonly cfg: Config,
    private readonly host: TouchHost,
  ) {
    this.press = new EndPress(game, (s) => {
      const at = host.ring();
      return at !== null && Math.hypot(at.x - s.x, at.y - s.y) <= cfg.survey.touchSnap;
    });
  }

  /** A finger is holding the ring down. */
  get pressing(): boolean {
    return this.press.held;
  }

  /** Give up a press on the ring (Esc, a right click): the finger then does nothing more. */
  abandonPress(): void {
    if (!this.touch?.pressing) return;
    this.press.abandon();
    this.touch = null;
  }

  /** The canal end is held on touch: a survey picked up by a tap is still going. */
  get held(): boolean {
    if (this.holding && this.game().phase !== 'surveying') this.letGo();
    return this.holding;
  }

  /** The held line has been aimed since the end was picked up. */
  get aimed(): boolean {
    return this.held && this.aimedAt !== null;
  }

  down(id: number, s: Screen, time: number): void {
    this.fingers.set(id, s);
    if (this.fingers.size === 1 && !this.camera) {
      this.touch = {
        id,
        start: s,
        startTime: time,
        last: s,
        sliding: false,
        pressing: false,
        aimBefore: this.aimedAt,
      };
      if (this.held || !this.host.hitsLockOrBoat(s)) this.touch.pressing = this.press.start(s);
      return;
    }
    if (this.fingers.size === 2 && !this.camera) {
      // A second finger: the touch becomes a camera gesture, and an aim it made is taken back.
      const t = this.touch;
      this.press.abandon();
      if (t?.sliding && this.held) this.restore(t.aimBefore);
      this.touch = null;
      this.camera = true;
      this.cameraPanning = false;
      this.cameraStart = this.middle() ?? s;
    }
  }

  move(id: number, s: Screen, _time: number): void {
    const before = this.fingers.get(id);
    if (!before) return;
    this.fingers.set(id, s);
    if (this.camera) {
      const [a, b] = this.pair(id, before);
      if (!a || !b) return;
      const m = this.middle();
      if (
        m &&
        Math.hypot(m.x - this.cameraStart.x, m.y - this.cameraStart.y) > this.cfg.survey.tapMove
      )
        this.cameraPanning = true;
      this.host.twoFinger(a.before, b.before, a.now, b.now, this.cameraPanning);
      this.host.poke();
      return;
    }
    const t = this.touch;
    if (!t || t.id !== id) return;
    if (t.pressing) {
      if (this.press.move(s)) return;
      // Slid off the ring: from here it is an ordinary slide.
      t.pressing = false;
      t.sliding = true;
      t.last = s;
    }
    if (!t.sliding && Math.hypot(s.x - t.start.x, s.y - t.start.y) > this.cfg.survey.tapMove)
      t.sliding = true;
    if (!t.sliding) return;
    if (this.held) {
      // The target is held above the fingertip, so the finger never covers the end of the line.
      const g = this.host.ground({ x: s.x, y: s.y - this.cfg.survey.touchLift });
      if (g) this.aim(g);
    } else {
      this.host.drag(t.last, s);
    }
    t.last = s;
    this.host.poke();
  }

  up(id: number, s: Screen, time: number): void {
    if (!this.fingers.delete(id)) return;
    if (this.camera) {
      if (this.fingers.size === 0) this.camera = false;
      return;
    }
    const t = this.touch;
    if (!t || t.id !== id) return;
    this.touch = null;
    if (t.pressing) {
      // However long it was held.
      if (!this.press.release(s)) return;
      if (this.game().phase === 'surveying') {
        this.holding = true;
        this.aimedAt = null;
      } else this.letGo();
      return;
    }
    const tap =
      !t.sliding &&
      time - t.startTime <= this.cfg.survey.tapTime &&
      Math.hypot(s.x - t.start.x, s.y - t.start.y) <= this.cfg.survey.tapMove;
    if (tap) this.tap(s);
    // Lifting after a slide leaves the line where it is, surveyed and not approved.
  }

  /** The browser took the touch away: forget it, and do nothing it would have done. */
  cancel(id: number): void {
    this.fingers.delete(id);
    if (this.touch?.id === id) {
      this.press.abandon();
      this.touch = null;
    }
    if (this.camera && this.fingers.size === 0) this.camera = false;
  }

  /** A tap that was not on the ring. */
  private tap(s: Screen): void {
    const game = this.game();
    if (!this.held) {
      if (this.host.hitsLockOrBoat(s)) game.toggleLock();
      return;
    }
    if (this.aimedAt && this.onStake(s)) {
      if (game.approveSurvey()) this.letGo();
      return;
    }
    const g = this.host.ground(s);
    if (g) this.aim(g);
  }

  /** Is `s` on the held line's target stake: its last stake, or its target ring? */
  private onStake(s: Screen): boolean {
    const plan = this.game().survey;
    if (!plan) return false;
    const last = plan.points[plan.points.length - 1];
    const ring = plan.status === 'blocked' && plan.blockedAt ? plan.blockedAt : plan.target;
    return (last !== undefined && this.near(s, last)) || this.near(s, ring);
  }

  private near(s: Screen, p: Pt): boolean {
    const at = this.host.screen(p);
    return at !== null && Math.hypot(at.x - s.x, at.y - s.y) <= this.cfg.survey.touchSnap;
  }

  private aim(p: Pt): void {
    this.game().updateSurvey(p);
    this.aimedAt = p;
  }

  /** Put the line back where it was aimed, or back to just picked up. */
  private restore(aim: Pt | null): void {
    const game = this.game();
    const end = game.site.path.end;
    if (aim) this.aim(aim);
    else if (end) {
      game.updateSurvey(end);
      this.aimedAt = null;
    }
  }

  private letGo(): void {
    this.holding = false;
    this.aimedAt = null;
  }

  /** The two fingers moving the camera, before and after finger `id` moved from `before`. */
  private pair(id: number, before: Screen): Array<{ before: Screen; now: Screen } | undefined> {
    const ids = [...this.fingers.keys()].slice(0, 2);
    return ids.map((k) => {
      const now = this.fingers.get(k) as Screen;
      return { before: k === id ? before : now, now };
    });
  }

  private middle(): Screen | null {
    const [a, b] = [...this.fingers.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  }
}
