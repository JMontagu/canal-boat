import { drawSealPrint, PRINT_REACH } from '../view/inkTextures';
import { edgeAt, EMBOSS, emblemAt, pressedHeight } from '../view/sealShape';

/** The seal's width on the page, in CSS pixels, and how far the button stands off the page. */
const SEAL = 84;
const STANDS = 5;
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
 * The start menu: "Start game" on a slip of parchment with a stamped red wax seal beside it, which
 * are one control. Held, the slip sinks and the wax gives a little. Released on, the wax sinks into
 * the page and leaves its print there, as an approved line's does in the dirt (opening AC-1). It
 * only shows what it is told; the loading screen decides what a press does.
 */
export class StartMenu {
  readonly el: HTMLDivElement;
  private readonly button: HTMLButtonElement;
  private readonly seal: HTMLDivElement;
  private readonly wax: HTMLCanvasElement;
  private readonly print: HTMLCanvasElement;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.style.cssText =
      'display:flex;align-items:center;gap:20px;cursor:pointer;user-select:none;-webkit-user-select:none';
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.textContent = 'Start game';
    this.button.style.cssText = [
      'font:inherit;font-size:25px;letter-spacing:0.03em;line-height:1;color:#2b2015',
      'padding:19px 28px 20px;margin:0;cursor:pointer;white-space:nowrap',
      // A ruled border, as round the title of an old plan.
      'border:1.5px solid #2b2015;outline:1px solid rgba(43,32,21,0.45);outline-offset:-6px',
      'border-radius:3px',
      'background:linear-gradient(#fbf3dc,#f3e6c4)',
      `transition:transform ${SINK}s,box-shadow ${SINK}s,background ${SINK}s`,
    ].join(';');
    this.seal = document.createElement('div');
    this.seal.setAttribute('aria-hidden', 'true');
    this.seal.style.cssText = `position:relative;flex:none;width:${SEAL}px;height:${SEAL}px`;
    this.print = this.draw(PRINT_REACH / REACH, drawSealPrint);
    this.wax = this.draw(1, drawWax);
    this.wax.style.transition = `transform ${SINK}s`;
    this.sunk = 0;
    this.el.append(this.button, this.seal);
    parent.append(this.el);
    this.pressed = false;
  }

  /** Is this point of the window on the button or the seal? */
  over(x: number, y: number): boolean {
    const b = this.button.getBoundingClientRect();
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return true;
    const s = this.seal.getBoundingClientRect();
    return Math.hypot(x - (s.left + s.right) / 2, y - (s.top + s.bottom) / 2) <= s.width / 2;
  }

  /** Push the button in and squash the wax a little, or let both go. */
  set pressed(down: boolean) {
    const { style } = this.button;
    style.transform = `translateY(${down ? STANDS - 1 : 0}px)`;
    style.boxShadow = down
      ? '0 1px 0 #a98f5e,inset 0 2px 5px rgba(80,55,20,0.35)'
      : `0 ${STANDS}px 0 #b79d6b,0 ${STANDS + 3}px 7px rgba(80,55,20,0.35)`;
    style.background = down ? '#ecdcb4' : 'linear-gradient(#fbf3dc,#f3e6c4)';
    // Squashed, the wax spreads a little.
    this.wax.style.transform = `scale(${down ? 1.05 : 1})`;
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

  /** Released on: the button stays in, and the wax sinks into the page over `WAX_GOES`. */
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
