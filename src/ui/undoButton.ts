import type { Config } from '../core/config';
import { drawUndoArrow, drawUndoPaper } from '../view/inkTextures';

/**
 * How the undo button shows: not at all with nothing to undo, dimmed while undo is blocked, and
 * full when a press would undo something (undo-redo AC-8, AC-9).
 */
export type UndoLook = 'hidden' | 'dim' | 'full';

/** What the button reads from the game: whether there is anything to undo, and whether it can. */
export interface UndoSource {
  readonly phase: string;
  readonly blocked: boolean;
  readonly history: { readonly canUndo: boolean };
}

/**
 * The look for the game as it is. There is something to undo while a survey is in progress, a
 * line is being worked (from its approval) or an approved line is in history.
 */
export function undoLook(game: UndoSource): UndoLook {
  const something = game.phase !== 'idle' || game.history.canUndo;
  if (!something) return 'hidden';
  return game.blocked ? 'dim' : 'full';
}

/** The button's opacity for a look, with the dimmed opacity read from the settings. */
export function lookOpacity(look: UndoLook, cfg: Config): number {
  if (look === 'hidden') return 0;
  return look === 'dim' ? cfg.ui.undoDim : 1;
}

/**
 * The button's opacity, easing toward its look's at a steady rate: from hidden to full takes
 * `ui.undoFade` seconds, and every other change the same rate (undo-redo AC-10).
 */
export class UndoFade {
  opacity = 0;

  update(dt: number, look: UndoLook, cfg: Config): number {
    const target = lookOpacity(look, cfg);
    const step = cfg.ui.undoFade > 0 ? dt / cfg.ui.undoFade : Infinity;
    const gap = target - this.opacity;
    this.opacity = Math.abs(gap) <= step ? target : this.opacity + Math.sign(gap) * step;
    return this.opacity;
  }
}

/** On-screen size of the button, in CSS pixels, and how far it keeps from the screen's edges. */
export const UNDO_BUTTON = { size: 52, margin: 10 };

/**
 * The undo button: a small scrap of parchment with an inked arrow, no words, in the bottom-left
 * corner (undo-redo AC-12). It fades with the game's state, and a click calls `onClick` and goes
 * no further, so it never reaches the world under it.
 */
export class UndoButton {
  readonly el: HTMLButtonElement;
  private readonly fade = new UndoFade();
  private look: UndoLook = 'hidden';
  private readonly ink: HTMLCanvasElement;
  private readonly paper: HTMLCanvasElement;

  constructor(parent: HTMLElement, colours: { ink: string; paper: string }, onClick: () => void) {
    const el = document.createElement('button');
    el.className = 'undo-button';
    el.type = 'button';
    el.setAttribute('aria-label', 'Undo');
    el.style.cssText = [
      // Fixed in the game, where the parent is the page; absolute in a studio tile.
      `position:${parent === document.body ? 'fixed' : 'absolute'}`,
      `left:${UNDO_BUTTON.margin}px`,
      `bottom:${UNDO_BUTTON.margin}px`,
      `width:${UNDO_BUTTON.size}px`,
      `height:${UNDO_BUTTON.size}px`,
      'padding:0',
      'border:0',
      'background:none',
      'cursor:pointer',
      'opacity:0',
      'visibility:hidden',
      'transition:bottom 0.9s ease',
    ].join(';');
    const layer = (cls: string, draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
      const canvas = document.createElement('canvas');
      const s = UNDO_BUTTON.size * 2;
      canvas.width = s;
      canvas.height = s;
      canvas.className = cls;
      canvas.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;transition:filter 0.2s';
      const ctx = canvas.getContext('2d');
      if (ctx) draw(ctx, s);
      el.append(canvas);
      return canvas;
    };
    this.paper = layer('paper', (ctx, s) => drawUndoPaper(ctx, s, colours.paper));
    const ink = layer('ink', (ctx, s) => drawUndoArrow(ctx, s, colours.ink));
    this.ink = ink;
    // Hovering darkens the ink and warms the paper.
    el.addEventListener('pointerenter', () => this.hover(true));
    el.addEventListener('pointerleave', () => this.hover(false));
    for (const type of ['pointerdown', 'pointerup', 'contextmenu', 'wheel'] as const) {
      el.addEventListener(type, (e) => e.stopPropagation());
    }
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      el.blur();
      onClick();
    });
    parent.append(el);
    this.el = el;
  }

  /** Darken the ink and warm the paper, as while the pointer is over it. */
  hover(on: boolean): void {
    this.ink.style.filter = on ? 'brightness(0.55)' : '';
    this.paper.style.filter = on ? 'sepia(0.35) saturate(1.4) brightness(1.05)' : '';
  }

  /**
   * Raise the button `px` above the corner, or settle it back with 0, easing between unless
   * `instant`.
   */
  lift(px: number, instant = false): void {
    const ease = this.el.style.transition;
    if (instant) this.el.style.transition = 'none';
    this.el.style.bottom = `${UNDO_BUTTON.margin + px}px`;
    if (instant) {
      void this.el.offsetHeight;
      this.el.style.transition = ease;
    }
  }

  /** Follow the look for this frame: `dt` in real seconds. */
  update(dt: number, look: UndoLook, cfg: Config): void {
    this.look = look;
    const o = this.fade.update(dt, look, cfg);
    this.el.style.opacity = o.toFixed(3);
    // With nothing to undo it takes no clicks, even as it fades, and once faded it is not there.
    this.el.style.pointerEvents = look === 'hidden' ? 'none' : 'auto';
    this.el.style.visibility = o <= 0 && look === 'hidden' ? 'hidden' : 'visible';
  }

  /** The look last given, for tests and the QA hook. */
  get state(): UndoLook {
    return this.look;
  }

  get opacity(): number {
    return this.fade.opacity;
  }

  dispose(): void {
    this.el.remove();
  }
}
