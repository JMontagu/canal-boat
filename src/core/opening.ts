import { LOCK_BOW } from './boat';
import type { Config } from './config';
import { GATES } from './lockGates';

/** Where the bow meets the shut gates, along from the lock's middle: the face of their top rail. */
export const GATE_FACE = GATES.along - GATES.half;

/** How fast the boat is still going as it touches the gates, in units a second. */
const TOUCH_SPEED = 0.5;
/** Seconds the boat takes to drift back from the gates, and then to ease on to its place. */
const DRIFT_BACK = 1.5;
const DRIFT_ON = 1.7;
/** The moment between the thud and the camera's first move, in seconds. */
const THUD_PAUSE = 0.5;
/** How long the boat rocks after the bump, and how long one rock to and fro takes, in seconds. */
const ROCK_TIME = 6;
const ROCK_PERIOD = 2.6;
/** How long a skip takes to bring the camera and the boat to their places, in seconds. */
const SKIP_TIME = 1;
/** The share of the ring's fade that the glint takes to go into it. */
const GLINT_GOES = 0.4;

/** When each thing in the opening happens, in seconds from the press that starts the game. */
export interface OpeningBeats {
  /** The boat comes into view, touches the gates, and is at rest. */
  enter: number;
  touch: number;
  rest: number;
  /** The camera starts to rise, and is up. */
  rise: number;
  up: number;
  /** The glint leaves the light and lands on the canal's end; the ring is then lit. */
  glint: number;
  land: number;
  lit: number;
}

/** The opening's beats, the same on every screen. */
export function openingBeats(o: Config['opening']): OpeningBeats {
  const enter = o.hold;
  const touch = enter + o.boatTime;
  const rest = touch + DRIFT_BACK + DRIFT_ON;
  const rise = touch + THUD_PAUSE;
  const up = rise + o.rise;
  const glint = Math.max(rest, up) + o.glintDelay;
  const land = glint + o.glintTime;
  const lit = land + o.ringFade;
  return { enter, touch, rest, rise, up, glint, land, lit };
}

/** Ease from 0 to 1 as `u` does, slow to start and to stop. */
export function ease(u: number): number {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
}

/** What the opening needs to know of the view it is seen in. */
export interface OpeningStage {
  /** Where the bow is, along from the lock's middle, as the boat first comes into the picture. */
  entry: number;
}

/** The boat as the opening has it, in place of where the lock run does. */
export interface StagedBoat {
  /** Where the bow is, along from the lock's middle. */
  bow: number;
  /** How far over it has rocked from the bump, in radians. */
  rock: number;
  /** True while it is under way, and so leaves a wake. */
  moving: boolean;
}

/** The glint and its ink trail, from when it leaves the light until the ring is lit. */
export interface OpeningGlint {
  /** How far through its flight it is, from 0 to 1. */
  flown: number;
  /** How far gone into the ring, from 0 as it lands to 1. */
  gone: number;
  /** How strongly its ink shows, from 1 until it lands to 0 as the ring is lit. */
  ink: number;
}

/** How much of `span` seconds have passed `since` they began, from 0 to 1. */
function share(since: number, span: number): number {
  if (since <= 0) return 0;
  return since >= span ? 1 : since / span;
}

/** Where the bow is at `t`: in from out of sight, a touch, a drift back, and on to its place. */
function bowAt(t: number, b: OpeningBeats, entry: number, recoil: number): number {
  if (t < b.touch) {
    const span = b.touch - b.enter;
    const run = GATE_FACE - entry;
    const touching = Math.min(TOUCH_SPEED, run / span);
    const coming = (2 * run) / span - touching;
    // Before it is in view it comes on at an even pace.
    const since = t - b.enter;
    if (since < 0) return entry + coming * since;
    return entry + coming * since + ((touching - coming) * since * since) / (2 * span);
  }
  // It has at least to come back off the gates to where it waits.
  const back = Math.max(recoil, GATE_FACE - LOCK_BOW);
  const since = t - b.touch;
  if (since < DRIFT_BACK) {
    const u = since / DRIFT_BACK;
    // It leaves as fast as it came, and slows to a stop.
    const leaving = Math.min(TOUCH_SPEED * DRIFT_BACK, 2 * back);
    return GATE_FACE - back * ease(u) - leaving * u * (1 - u) * (1 - u);
  }
  const from = GATE_FACE - back;
  return t >= b.rest ? LOCK_BOW : from + (LOCK_BOW - from) * ease((since - DRIFT_BACK) / DRIFT_ON);
}

/** How far over the boat has rocked `since` seconds after the bump. */
function rockAt(since: number, settle: number): number {
  if (since <= 0 || since >= ROCK_TIME) return 0;
  const left = 1 - since / ROCK_TIME;
  return settle * left * left * Math.sin((since / ROCK_PERIOD) * 2 * Math.PI);
}

/**
 * The opening: a boat comes in to a shut lock and bumps its gates, and the camera rises to show
 * where the canal has to go. This is its clock and everything that happens by it; the camera's
 * path is `OpeningCamera`'s. It only says how things should look meanwhile and when the
 * thud sounds, and changes nothing in the game. It stands at its first moment until it is updated.
 */
export class Opening {
  time = 0;
  /** Seconds since the player skipped it, or null if they haven't. */
  private sinceSkip: number | null = null;

  constructor(
    private readonly cfg: Config,
    private readonly stage: () => OpeningStage,
    private readonly events: { onBump?: () => void } = {},
  ) {}

  get beats(): OpeningBeats {
    return openingBeats(this.cfg.opening);
  }

  update(dt: number): void {
    const { touch } = this.beats;
    const was = this.time;
    this.time += dt;
    if (this.sinceSkip !== null) this.sinceSkip += dt;
    else if (was < touch && this.time >= touch) this.events.onBump?.();
  }

  /**
   * Bring it to its end in about a second. Everything goes on as it was and is eased over to its
   * place, so that nothing jumps or stops short; the thud, if it is still to come, doesn't.
   */
  skip(): void {
    this.sinceSkip ??= 0;
  }

  /** How far a skip has brought things from where they would be to their places, from 0 to 1. */
  get skipped(): number {
    return ease((this.sinceSkip ?? 0) / SKIP_TIME);
  }

  /** True once the ring is lit and the player can play. */
  get done(): boolean {
    return this.time >= this.beats.lit || (this.sinceSkip ?? 0) >= SKIP_TIME;
  }

  get boat(): StagedBoat {
    const { beats, time, skipped } = this;
    const bow = bowAt(time, beats, this.stage().entry, this.cfg.opening.recoil);
    return {
      bow: bow + (LOCK_BOW - bow) * skipped,
      rock: rockAt(time - beats.touch, this.cfg.opening.settle) * (1 - skipped),
      moving: time < beats.touch,
    };
  }

  /** True once the ring may show: from when the glint lands, or at once if it is skipped. */
  get ring(): boolean {
    return this.sinceSkip !== null || this.time >= this.beats.land;
  }

  /** The glint and its ink, or null while there is none. A skip leaves both out. */
  get glint(): OpeningGlint | null {
    const { time } = this;
    const { glint, land, lit } = this.beats;
    if (this.sinceSkip !== null || time < glint || time >= lit) return null;
    return {
      flown: share(time - glint, land - glint),
      gone: share(time - land, (lit - land) * GLINT_GOES),
      ink: 1 - share(time - land, lit - land),
    };
  }
}
