import { drawSealPrint, PRINT_REACH } from '../view/inkTextures';
import { edgeAt, EMBOSS, emblemAt, pressedHeight } from '../view/sealShape';
import { drawInk, drawRules, drawSlip, loadSlipFont, SLIP_FONT, SLIP_MARGIN } from './paperSlip';

/** The seal's width on the page, and the button's size, in CSS pixels. */
const SEAL = 128;
const SLIP = { w: 204, h: 70 } as const;
/** How far the slip stands off the page at rest, and under a mouse, in CSS pixels. */
const STANDS = 2;
const LIFTED = 4;
/** How long the button takes to sink and the wax to give under a press, in seconds. */
const SINK = 0.08;
/** How long the wax takes to go into the page once released on, in seconds. */
export const WAX_GOES = 0.4;
/** How far past the wax's radius it is drawn, to take in its uneven edge. */
const REACH = 1.1;
/** The wax, as the survey's seal: its colour in shade and in light, and its shine. */
const WAX = { dark: [70, 6, 14], lit: [188, 30, 42], shine: [255, 206, 196] } as const;
/** Where the light comes from: over the reader's left shoulder. */
const LIGHT = [-0.45, 0.55, 0.7] as const;

/** The stamped wax's height at (x, y), +y up, in units of its radius, or null off its edge. */
function waxAt(x: number, y: number): number | null {
  const rho = Math.hypot(x, y) / edgeAt(Math.atan2(-y, x));
  if (rho > 1) return null;
  return pressedHeight(rho) + EMBOSS * emblemAt(x / 0.92, y / 0.92);
}

/**
 * A picture `w` by `h` CSS pixels, painted in CSS pixels but three times as fine, for a sharp
 * screen. An image, as a browser shrinks those smoothly on a coarser one and a canvas roughly.
 */
function picture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = w * 3;
  canvas.height = h * 3;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(3, 3);
    draw(ctx);
  }
  return canvas.toDataURL();
}

/** Draw the stamped wax from straight above, `s` pixels square, lit from the top left. */
export function drawWax(ctx: CanvasRenderingContext2D, s: number): void {
  const img = ctx.createImageData(s, s);
  const r = s / 2 / REACH;
  const step = 1 / r;
  const strength = Math.hypot(...LIGHT);
  for (let j = 0; j < s; j++)
    for (let i = 0; i < s; i++) {
      const x = (i + 0.5 - s / 2) / r;
      const y = (s / 2 - j - 0.5) / r;
      const h = waxAt(x, y);
      if (h === null) continue;
      const slope = (dx: number, dy: number): number =>
        ((waxAt(x + dx, y + dy) ?? 0) - (waxAt(x - dx, y - dy) ?? 0)) / (2 * step);
      const [nx, ny] = [-slope(step, 0), -slope(0, step)];
      const facing =
        (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) / (Math.hypot(nx, ny, 1) * strength);
      const light = Math.min(1, Math.max(0, 0.18 + 0.82 * facing));
      // The stamp's raised face is rubbed brighter, as on the seal in the game.
      const raised = emblemAt(x / 0.92, y / 0.92);
      const shine = Math.max(0, facing) ** 26 * 0.75 + raised * 0.3;
      // Soft to the last pixel at its edge.
      const edge = Math.min(1, (edgeAt(Math.atan2(-y, x)) - Math.hypot(x, y)) * r);
      const k = (j * s + i) * 4;
      for (let c = 0; c < 3; c++) {
        const wax = WAX.dark[c]! + (WAX.lit[c]! - WAX.dark[c]!) * light;
        img.data[k + c] = wax + (WAX.shine[c]! - wax) * Math.min(1, shine);
      }
      img.data[k + 3] = 255 * edge;
    }
  ctx.putImageData(img, 0, 0);
}

/**
 * The start menu: "Start game" on a slip of parchment with a stamped red wax seal centred above it,
 * which are one control. Under a mouse the slip lifts a little. Held, it lies flat on the page and the wax
 * gives a little. Released on, the wax sinks into
 * the page and leaves its print there, as an approved line's does in the dirt (opening AC-1). It
 * only shows what it is told; the loading screen decides what a press does.
 */
export class StartMenu {
  readonly el: HTMLDivElement;
  private readonly button: HTMLButtonElement;
  private readonly slip: HTMLDivElement;
  private readonly rules: HTMLImageElement;
  private readonly heavyRules: HTMLImageElement;
  private readonly seal: HTMLDivElement;
  private readonly wax: HTMLCanvasElement;
  private readonly print: HTMLCanvasElement;
  private down = false;
  private under = false;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.style.cssText =
      'display:flex;flex-direction:column;align-items:center;gap:20px;cursor:pointer;user-select:none;-webkit-user-select:none';
    this.button = document.createElement('button');
    this.button.type = 'button';
    // The page's own focus ring gives way to heavier ruled lines.
    this.button.style.cssText =
      `position:relative;display:block;width:${SLIP.w}px;height:${SLIP.h}px;padding:0;margin:0;` +
      'border:0;outline:0;background:none;font:inherit;cursor:inherit';
    this.slip = document.createElement('div');
    this.slip.style.cssText =
      'position:absolute;inset:0;display:grid;place-items:center;' +
      `transition:transform ${SINK}s,filter ${SINK}s`;
    const layer = (draw: (ctx: CanvasRenderingContext2D) => void): HTMLImageElement => {
      const [w, h] = [SLIP.w + 2 * SLIP_MARGIN, SLIP.h + 2 * SLIP_MARGIN];
      const image = document.createElement('img');
      image.src = picture(w, h, draw);
      image.alt = '';
      image.style.cssText = `position:absolute;left:${-SLIP_MARGIN}px;top:${-SLIP_MARGIN}px;width:${w}px;height:${h}px;max-width:none;pointer-events:none`;
      this.slip.append(image);
      return image;
    };
    layer((ctx) => drawSlip(ctx, SLIP.w, SLIP.h));
    this.rules = layer((ctx) => drawRules(ctx, SLIP.w, SLIP.h, 1));
    this.heavyRules = layer((ctx) => drawRules(ctx, SLIP.w, SLIP.h, 2.1));
    loadSlipFont();
    const words = document.createElement('span');
    words.textContent = 'Start game';
    const ink = picture(SLIP.w, SLIP.h, (ctx) => drawInk(ctx, SLIP.w, SLIP.h));
    words.style.cssText =
      `position:relative;font:25px/1.5 '${SLIP_FONT}',Georgia,serif;letter-spacing:0.02em;` +
      `white-space:nowrap;color:transparent;background:url(${ink}) 0 0/${SLIP.w}px ${SLIP.h}px;` +
      '-webkit-background-clip:text;background-clip:text';
    this.slip.append(words);
    this.button.append(this.slip);
    this.button.addEventListener('focus', () => {
      this.focused = this.button.matches(':focus-visible');
    });
    this.button.addEventListener('blur', () => (this.focused = false));
    this.seal = document.createElement('div');
    this.seal.setAttribute('aria-hidden', 'true');
    this.seal.style.cssText = `position:relative;flex:none;width:${SEAL}px;height:${SEAL}px`;
    this.print = this.draw(PRINT_REACH / REACH, drawSealPrint);
    this.wax = this.draw(1, drawWax);
    this.wax.style.transition = `transform ${SINK}s`;
    this.sunk = 0;
    this.el.append(this.seal, this.button);
    parent.append(this.el);
    this.focused = false;
    this.stand();
  }

  /** Is this point of the window on the button or the seal? */
  over(x: number, y: number): boolean {
    const b = this.button.getBoundingClientRect();
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return true;
    const s = this.seal.getBoundingClientRect();
    return Math.hypot(x - (s.left + s.right) / 2, y - (s.top + s.bottom) / 2) <= s.width / 2;
  }

  /** Press the slip flat and squash the wax a little, or let both go. */
  set pressed(down: boolean) {
    this.down = down;
    this.stand();
  }

  /** Is a mouse over it? The slip and the wax lift a little to meet it. */
  set hovered(under: boolean) {
    this.under = under;
    this.stand();
  }

  /** Has the keyboard's focus reached it? Its ruled border is drawn heavier. */
  set focused(on: boolean) {
    this.rules.style.visibility = on ? 'hidden' : 'visible';
    this.heavyRules.style.visibility = on ? 'visible' : 'hidden';
  }

  /** Stand the slip off the page as far as it should be: its shadow closes up as it goes down. */
  private stand(): void {
    const off = this.down ? 0 : this.under ? LIFTED : STANDS;
    const { style } = this.slip;
    style.transform = `translateY(${-off}px)`;
    style.filter =
      `drop-shadow(0 0.5px 0.5px rgba(80,55,20,0.45)) ` +
      `drop-shadow(0 ${off}px ${off * 0.9}px rgba(80,55,20,${this.down ? 0 : 0.38}))` +
      (this.down ? ' sepia(0.22) brightness(0.96)' : '');
    // Squashed, the wax spreads a little.
    this.wax.style.transform = this.down ? 'scale(1.05)' : `translateY(${STANDS - off}px)`;
  }

  /** How far the wax has gone into the page, from 0 to 1. Its print is under it from the start. */
  set sunk(u: number) {
    const { style } = this.wax;
    style.opacity = String(1 - u);
    // Its shadow closes up as it goes down.
    const off = 3 * (1 - u);
    style.filter = `drop-shadow(0 ${off}px ${off}px rgba(60,20,10,0.45))`;
    this.print.style.visibility = u > 0 ? 'visible' : 'hidden';
  }

  /** Released on: the slip stays flat, and the wax sinks into the page over `WAX_GOES`. */
  release(): void {
    this.pressed = true;
    const gentle = `${WAX_GOES}s ease-in-out`;
    this.wax.style.transition = `transform ${SINK}s,opacity ${gentle},filter ${gentle}`;
    this.sunk = 1;
  }

  /** A picture filling the seal's place, `scale` times its size. */
  private draw(
    scale: number,
    paint: (ctx: CanvasRenderingContext2D, s: number) => void,
  ): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.round(SEAL * scale * 3);
    const out = ((1 - scale) / 2) * 100;
    canvas.style.cssText = `position:absolute;left:${out}%;top:${out}%;width:${scale * 100}%;height:${scale * 100}%;cursor:inherit`;
    const ctx = canvas.getContext('2d');
    if (ctx) paint(ctx, canvas.width);
    this.seal.append(canvas);
    return canvas;
  }
}
