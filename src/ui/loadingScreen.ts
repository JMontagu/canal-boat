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

/** What the gate reads from an event: when it was made and, for a key, which and if it repeats. */
export interface GatedInput {
  type: string;
  timeStamp: number;
  code?: string;
  repeat?: boolean;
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
 * The parchment page over the window while the game loads. The page itself is in `index.html`, so
 * it shows before any code has arrived; this keeps input from the game until the page starts to
 * fade, then fades it and takes it away.
 */
export class LoadingScreen {
  private readonly gate = new InputGate();

  constructor(private readonly el: HTMLElement) {
    // First in line for every event, ahead of the game's own listeners.
    for (const type of INPUTS)
      window.addEventListener(type, (e) => this.filter(e), { capture: true, passive: false });
  }

  /** Start to fade, over `seconds`, and let the player play. At 0 it goes at once. */
  fade(seconds: number): void {
    this.gate.open(performance.now());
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
    // No browser menu over the page. Keys keep their browser meaning, such as reload.
    if (e.type === 'contextmenu') e.preventDefault();
  }
}
