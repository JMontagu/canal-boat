import type { Config } from '../core/config';
import type { Game } from '../core/game';
import type { Pt } from '../core/heightmap';
import { Press, pressedStill, ringPress, sealPress, type Pressable } from './press';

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
  /** Where the wax seal is on screen, or null when there is none in view. */
  seal(): Screen | null;
  /** Is the lock or the boat under this point on screen? */
  hitsLockOrBoat(s: Screen): boolean;
  /** One finger moved: the land under it follows it. */
  drag(from: Screen, to: Screen): void;
  /** Two fingers moved: zoom, turn and, once `panning`, pan. */
  twoFinger(pa: Screen, pb: Screen, na: Screen, nb: Screen, panning: boolean): void;
  /** Is the camera moving by itself, and so what is on screen moving under a still finger? */
  cameraMoving(): boolean;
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
  /** It is holding down the ring or the seal. */
  pressing: boolean;
  /** It has aimed the line, which lifting it then places. */
  aimedNow: boolean;
  /** Where the line was aimed before this touch, to put it back if it becomes a camera gesture. */
  aimBefore: Pt | null;
  placedBefore: boolean;
}

/**
 * Touch input for planning (survey AC-10 to AC-16, AC-20, AC-31 to AC-33; camera-and-controls
 * AC-7 to AC-10). Pressing and releasing the canal end's ring picks it up, and again puts it down.
 * While it is held, one finger aims the line, sliding with the target held above the fingertip or
 * tapping it into place, which places it; pressing and releasing the wax seal at its end approves
 * it. Not holding the end, one finger pans and a tap on the lock or boat works the weir. Two
 * fingers always move the camera. The settings are read at each touch, so a live change takes
 * effect on the next one.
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

  private readonly press = new Press();
  private readonly ringTarget: Pressable;
  private readonly sealTarget: Pressable;

  constructor(
    private readonly game: () => Game,
    private readonly cfg: Config,
    private readonly host: TouchHost,
  ) {
    this.ringTarget = ringPress(game, (s) => this.within(host.ring(), s));
    this.sealTarget = sealPress(game, (s) => this.within(host.seal(), s));
  }

  /** What a finger is holding down. */
  get pressing(): 'ring' | 'seal' | null {
    return this.press.held;
  }

  /** Give up a press on the ring or seal (Esc, a right click): the finger then does nothing more. */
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
        aimedNow: false,
        aimBefore: this.aimedAt,
        placedBefore: this.game().sealPoint !== null,
      };
      // The ring and the seal are pressed before the lock or boat behind them.
      const target = this.nearest(s);
      this.touch.pressing = this.press.start(
        // Where it is now decides what was pressed; after that, only the finger's own travel.
        this.host.cameraMoving() && target.on(s)
          ? pressedStill(target, s, this.cfg.survey.touchSnap)
          : target,
        s,
      );
      return;
    }
    if (this.fingers.size === 2 && !this.camera) {
      // A second finger: the touch becomes a camera gesture, and an aim it made is taken back.
      const t = this.touch;
      this.press.abandon();
      if (t?.sliding && this.held) this.restore(t.aimBefore, t.placedBefore);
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
      // Slid off: from here it is an ordinary slide.
      t.pressing = false;
      t.sliding = true;
      t.last = s;
    }
    if (!t.sliding && Math.hypot(s.x - t.start.x, s.y - t.start.y) > this.cfg.survey.tapMove)
      t.sliding = true;
    if (!t.sliding) return;
    if (this.held) {
      if (this.aimAbove(s)) t.aimedNow = true;
    } else {
      this.host.drag(t.last, s);
    }
    t.last = s;
    this.host.poke();
  }

  /** The camera moved by itself: keep the line being aimed above a still finger (opening AC-22). */
  reaim(): void {
    const t = this.touch;
    if (t?.aimedNow && this.held) this.aimAbove(t.last);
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
    // Lifting after aiming places the line.
    if (t.aimedNow) this.game().placeSurvey();
    const tap =
      !t.sliding &&
      time - t.startTime <= this.cfg.survey.tapTime &&
      Math.hypot(s.x - t.start.x, s.y - t.start.y) <= this.cfg.survey.tapMove;
    if (tap) this.tap(s);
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

  /** A tap that was not on the ring or the seal. */
  private tap(s: Screen): void {
    const game = this.game();
    if (!this.held) {
      if (this.host.hitsLockOrBoat(s)) game.toggleLock();
      return;
    }
    const g = this.host.ground(s);
    if (g) {
      this.aim(g);
      game.placeSurvey();
    }
  }

  private within(at: Screen | null, s: Screen): boolean {
    return at !== null && Math.hypot(at.x - s.x, at.y - s.y) <= this.cfg.survey.touchSnap;
  }

  /** Of the ring and the seal, the one whose middle is nearer the finger. */
  private nearest(s: Screen): Pressable {
    const away = (at: Screen | null): number =>
      at ? Math.hypot(at.x - s.x, at.y - s.y) : Infinity;
    return away(this.host.seal()) < away(this.host.ring()) ? this.sealTarget : this.ringTarget;
  }

  /** Aim the held line from a finger at `s`. False over the sky, where the line stays as it was. */
  private aimAbove(s: Screen): boolean {
    // The target is held above the fingertip, so the finger never covers the end of the line.
    const g = this.host.ground({ x: s.x, y: s.y - this.cfg.survey.touchLift });
    if (g) this.aim(g);
    return g !== null;
  }

  private aim(p: Pt): void {
    this.game().updateSurvey(p);
    this.aimedAt = p;
  }

  /** Put the line back where it was aimed, or back to just picked up. */
  private restore(aim: Pt | null, placed: boolean): void {
    const game = this.game();
    const end = game.site.path.end;
    if (aim) {
      this.aim(aim);
      if (placed) game.placeSurvey();
    } else if (end) {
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
