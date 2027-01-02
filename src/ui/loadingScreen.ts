import { StartMenu, WAX_GOES } from './startMenu';

/** Every kind of input the game listens for, or that follows from one it does. */
const INPUTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'touchstart',
  'touchmove',
  'touchend',
  'wheel',
  'keydown',
  'keyup',
] as const;

/** The events a browser may let sound start from. */
const WAKING = ['pointerup', 'touchend', 'click', 'keydown'];

/**
 * What is read from an event: when it was made; for a key, which and if it repeats; and for a
 * pointer, which, where and with what buttons.
 */
export interface GatedInput {
  type: string;
  timeStamp: number;
  code?: string;
  repeat?: boolean;
  pointerId?: number;
  pointerType?: string;
  clientX?: number;
  clientY?: number;
  button?: number;
  buttons?: number;
}

/**
 * Decides which input reaches the game: none made before the gate opens. It goes by when an event
 * was made, not when it arrives, as the browser delivers late what was pressed while the map was
 * being built. A key held down since then stays ignored until it is let go.
 */
export class InputGate {
  private openedAt = Infinity;
  private readonly heldBefore = new Set<string>();

  /** Let through input made from `now` on, in the clock of `Event.timeStamp`. */
  open(now: number): void {
    this.openedAt = now;
  }

  passes(e: GatedInput): boolean {
    const code = e.code ?? '';
    if (e.timeStamp < this.openedAt) {
      if (e.type === 'keydown') this.heldBefore.add(code);
      if (e.type === 'keyup') this.heldBefore.delete(code);
      return false;
    }
    if (e.type === 'keydown' && e.repeat && this.heldBefore.has(code)) return false;
    if (e.type === 'keydown' || e.type === 'keyup') this.heldBefore.delete(code);
    return true;
  }
}

/**
 * The press that starts the game, once the start menu shows: a finger or the left button let go on
 * the menu, having gone down there and not slid off since, or Space or Enter as it goes down. As
 * on the survey's seal, a second finger or button, or Esc, gives the press up (opening AC-1).
 */
export class StartPress {
  /** The pointer that holds the menu down, or null. */
  private held: number | null = null;
  /** Is a mouse over the menu? */
  hovered = false;

  /** `over` tells if a point of the window is on the menu, which has shown `since` then. */
  constructor(
    private readonly over: (x: number, y: number) => boolean,
    private readonly since = 0,
  ) {}

  /** Is the menu held down? */
  get pressed(): boolean {
    return this.held !== null;
  }

  /** Does this event start the game? */
  starts(e: GatedInput): boolean {
    // The browser delivers late what was pressed while the map was being built.
    if (e.timeStamp < this.since) return false;
    if (e.type === 'keydown') {
      if (e.code === 'Escape') this.held = null;
      return !e.repeat && (e.code === 'Space' || e.code === 'Enter');
    }
    const id = e.pointerId ?? 0;
    const on = this.over(e.clientX ?? 0, e.clientY ?? 0);
    if (e.type === 'pointerdown') {
      this.held = this.held === null && (e.button ?? 0) === 0 && on ? id : null;
    } else if (e.type === 'pointermove') {
      this.hovered = e.pointerType === 'mouse' && on;
      // Another button going down on a held mouse comes as a move.
      if (id === this.held && (!on || (e.buttons ?? 1) !== 1)) this.held = null;
    } else if (e.type === 'pointercancel') {
      if (id === this.held) this.held = null;
    } else if (e.type === 'pointerup' && id === this.held) {
      this.held = null;
      return on;
    }
    return false;
  }
}

/**
 * Does this event skip an opening that was started by one made at `startedAt`? Any press, tap or key
 * does, as it goes down, so that the rest of the starting press doesn't.
 */
export function isSkip(e: GatedInput, startedAt: number): boolean {
  if (e.timeStamp <= startedAt) return false;
  return e.type === 'pointerdown' || (e.type === 'keydown' && !e.repeat);
}

/** What the page tells the game while it waits and the opening plays. */
export interface StartEvents {
  /** The press that starts the game, told within it so that it may wake the sound. */
  begin: () => void;
  /** The wax has gone into the page: the page fades, and the opening's clock starts. */
  play: () => void;
  /**
   * Every press from then until the game opens, as some browsers let sound start only from the end
   * of a touch or a click, which come after the press itself.
   */
  wake: () => void;
  /** A press that skips the opening. */
  skip: () => void;
}

/**
 * The parchment page over the window while the game loads. The page itself is in `index.html`, so
 * it shows before any code has arrived; this keeps input from the game until it is opened, and
 * fades the page and takes it away.
 */
export class LoadingScreen {
  private readonly gate = new InputGate();
  private press: StartPress | null = null;
  private menu: StartMenu | null = null;
  private events: StartEvents | null = null;
  private startedAt = Infinity;

  constructor(private readonly el: HTMLElement) {
    // First in line for every event, ahead of the game's own listeners.
    for (const type of INPUTS)
      window.addEventListener(type, (e) => this.filter(e), { capture: true, passive: false });
  }

  /** Show the start menu in place of "Loading...", and wait there for it to be pressed. */
  waitForStart(events: StartEvents): void {
    this.events = events;
    this.el.textContent = '';
    const menu = new StartMenu(this.el);
    this.menu = menu;
    this.press = new StartPress((x, y) => menu.over(x, y), performance.now());
  }

  /** Let the player play. */
  open(): void {
    this.gate.open(performance.now());
  }

  /** Start to fade, over `seconds`. At 0 it goes at once. */
  fade(seconds: number): void {
    this.el.style.pointerEvents = 'none';
    if (seconds <= 0) {
      this.el.remove();
      return;
    }
    const fading = this.el.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: seconds * 1000,
      easing: 'ease-in-out',
      fill: 'forwards',
    });
    fading.onfinish = () => this.el.remove();
  }

  private filter(e: Event): void {
    if (this.gate.passes(e as Event & GatedInput)) return;
    e.stopImmediatePropagation();
    if (this.press?.starts(e as Event & GatedInput)) {
      this.press = null;
      this.startedAt = e.timeStamp;
      this.menu?.release();
      this.events?.begin();
      window.setTimeout(() => this.events?.play(), WAX_GOES * 1000);
    } else if (!this.press) {
      if (isSkip(e as Event & GatedInput, this.startedAt)) this.events?.skip();
      if (WAKING.includes(e.type)) this.events?.wake();
    }
    if (this.press && this.menu) {
      this.menu.pressed = this.press.pressed;
      this.menu.hovered = this.press.hovered;
    }
    // No browser menu over the page. Keys keep their browser meaning, such as reload.
    if (e.type === 'contextmenu') e.preventDefault();
  }
}
