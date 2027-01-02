import { mulberry32 } from '../core/noise';
import caslon from './fonts/start-game-caslon.woff2?inline';

/*! "Start game" is set in Libre Caslon Text, cut down to its letters. Copyright 2018 The Libre Caslon
 * Text Project Authors (https://github.com/thundernixon/Libre-Caslon), SIL Open Font License 1.1
 * (https://openfontlicense.org). */

/** The typeface's name on the page: Caslon, the English printer's everyday type. */
export const SLIP_FONT = 'Start Game Caslon';

let loaded = false;
/** Make the typeface known to the page. It is part of the file, so nothing is fetched. */
export function loadSlipFont(): void {
  if (loaded) return;
  loaded = true;
  const face = new FontFace(SLIP_FONT, `url(${caslon})`);
  document.fonts.add(face);
  // Should it fail, the page's own serif stands in.
  void face.load().catch(() => undefined);
}

/** How far the paper's canvas reaches past the slip on each side, for its uneven edge, in pixels. */
export const SLIP_MARGIN = 3;
const PAPER = '#fbf1d6';
const INK = '43, 32, 21';
/** The laid paper's fine lines, and the wider-spaced chain lines across them, in pixels apart. */
const LAID = 2.4;
const CHAIN = 31;

/** A hand-cut slip of laid paper, `w` by `h` pixels inside its margin. Transparent round it. */
export function drawSlip(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rand = mulberry32(1793);
  const m = SLIP_MARGIN;
  // Cut with a knife along a rule: nearly straight, square at the corners.
  const edge: Array<[number, number]> = [];
  const corners: Array<[number, number]> = [
    [m, m + 0.8],
    [m + w, m - 0.5],
    [m + w - 0.7, m + h],
    [m + 0.6, m + h - 0.6],
  ];
  corners.forEach(([ax, ay], k) => {
    const [bx, by] = corners[(k + 1) % 4]!;
    const long = Math.hypot(bx - ax, by - ay);
    const steps = Math.round(long / 16);
    for (let i = 0; i < steps; i++) {
      const off = i === 0 ? 0 : (rand() - 0.5) * 0.8;
      const t = i / steps;
      edge.push([
        ax + (bx - ax) * t + ((by - ay) / long) * off,
        ay + (by - ay) * t - ((bx - ax) / long) * off,
      ]);
    }
  });
  ctx.save();
  ctx.beginPath();
  for (const [x, y] of edge) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.clip();
  const [W, H] = [w + 2 * m, h + 2 * m];
  // Cloudy, as handmade paper is.
  for (let i = 0; i < 26; i++) {
    const [x, y, r] = [rand() * W, rand() * H, 12 + rand() * 26];
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand() < 0.6 ? '176, 140, 80' : '255, 252, 240';
    cloud.addColorStop(0, `rgba(${tone}, ${0.05 + rand() * 0.08})`);
    cloud.addColorStop(1, `rgba(${tone}, 0)`);
    ctx.fillStyle = cloud;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineWidth = 0.6;
  for (let y = 0; y < H; y += LAID) {
    ctx.strokeStyle = `rgba(170, 125, 55, ${0.05 + rand() * 0.05})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y + 0.3);
    ctx.stroke();
  }
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = 'rgba(170, 125, 55, 0.13)';
  for (let x = CHAIN * 0.6; x < W; x += CHAIN) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 0.4, H);
    ctx.stroke();
  }
  // Stray fibres and specks from the vat.
  for (let i = 0; i < 34; i++) {
    const [x, y, turn, long] = [rand() * W, rand() * H, rand() * Math.PI, 2 + rand() * 5];
    const [dx, dy] = [Math.cos(turn) * long, Math.sin(turn) * long];
    ctx.strokeStyle = `rgba(105, 78, 42, ${0.1 + rand() * 0.16})`;
    ctx.lineWidth = 0.35 + rand() * 0.35;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.5 + dy * 0.3, y + dy * 0.5 - dx * 0.3, x + dx, y + dy);
    ctx.stroke();
  }
  // The cut edge takes the dust.
  ctx.beginPath();
  for (const [x, y] of edge) ctx.lineTo(x, y);
  ctx.closePath();
  for (const [wide, dark] of [
    [7, 0.07],
    [3, 0.1],
    [1, 0.28],
  ] as const) {
    ctx.lineWidth = wide;
    ctx.strokeStyle = `rgba(150, 105, 40, ${dark})`;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The double border ruled in ink round the slip, as round the title of an old plan: a thick line
 * and a thin one inside it, which a quill leaves a little uneven. `weight` thickens both.
 */
export function drawRules(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  weight: number,
): void {
  const rand = mulberry32(88);
  ctx.fillStyle = `rgba(${INK}, 0.92)`;
  // One unbroken stroke, whose two sides each wander a hair.
  const rule = (ax: number, ay: number, bx: number, by: number, wide: number): void => {
    const long = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [-(by - ay) / long, (bx - ax) / long];
    const steps = Math.max(3, Math.round(long / 14));
    const side = (way: number): Array<[number, number]> =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const off = way * wide * weight * (0.43 + rand() * 0.14);
        return [ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off];
      });
    ctx.beginPath();
    for (const [x, y] of [...side(1), ...side(-1).reverse()]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  };
  for (const [inset, wide] of [
    [6, 1.5],
    [9.5, 0.6],
  ] as const) {
    const [l, t] = [SLIP_MARGIN + inset, SLIP_MARGIN + inset];
    const [r, b] = [SLIP_MARGIN + w - inset, SLIP_MARGIN + h - inset];
    // The ruled lines just meet, or just cross, at the corners.
    const o = wide * 0.5;
    rule(l - o, t, r + o, t, wide);
    rule(r, t - o, r, b + o, wide);
    rule(l - o, b, r + o, b, wide);
    rule(l, t - o, l, b + o, wide);
  }
}

/** Printer's ink, denser here and thinner there, which shows through the letters' shapes. */
export function drawInk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rand = mulberry32(7);
  ctx.fillStyle = `rgb(${INK})`;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < w * 1.6; i++) {
    const [x, y, r] = [rand() * w, rand() * h, 0.6 + rand() * 2.6];
    const thin = ctx.createRadialGradient(x, y, 0, x, y, r);
    thin.addColorStop(0, `rgba(128, 98, 62, ${0.15 + rand() * 0.3})`);
    thin.addColorStop(1, 'rgba(128, 98, 62, 0)');
    ctx.fillStyle = thin;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
