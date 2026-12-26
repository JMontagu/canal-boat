import type { DeckEnds } from '../core/footpath';
import * as THREE from 'three';
import { mulberry32 } from '../core/noise';

/**
 * Hand-drawn marks for the survey overlay, painted on a canvas. They are white or grey on a
 * transparent background so the overlay can tint them with ink colours. Each returns null where
 * there is no DOM, such as in tests, and the overlay then falls back to plain colour.
 */
function paint(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat = false,
  height = size,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/** A circle that wobbles a little, as if drawn freehand with a nib. */
function inkCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  seed: number,
): void {
  const rand = mulberry32(seed);
  const phase = rand() * 6;
  ctx.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const rr = r + Math.sin(a * 3 + phase) * r * 0.012 + Math.sin(a * 7 + phase * 2) * r * 0.006;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function nibStyle(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** A surveyor's circle with cross-hairs: the mark for a snap point. */
export function compassRingTexture(): THREE.CanvasTexture | null {
  return paint(256, (ctx, s) => {
    const c = s / 2;
    nibStyle(ctx, 6);
    inkCircle(ctx, c, c, s * 0.36, 3);
    nibStyle(ctx, 3);
    inkCircle(ctx, c, c, s * 0.27, 5);
    nibStyle(ctx, 5);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * s * 0.3, c + Math.sin(a) * s * 0.3);
      ctx.lineTo(c + Math.cos(a) * s * 0.48, c + Math.sin(a) * s * 0.48);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c, c, s * 0.03, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A compass rose with an eight-point star and a double ring: the mark for the dock. */
export function compassRoseTexture(): THREE.CanvasTexture | null {
  return paint(256, (ctx, s) => {
    const c = s / 2;
    nibStyle(ctx, 5);
    inkCircle(ctx, c, c, s * 0.4, 7);
    nibStyle(ctx, 2.5);
    inkCircle(ctx, c, c, s * 0.34, 9);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 - Math.PI / 2;
      const long = k % 2 === 0;
      const tip = s * (long ? 0.46 : 0.3);
      const w = long ? 0.1 : 0.06;
      const tx = c + Math.cos(a) * tip;
      const ty = c + Math.sin(a) * tip;
      const lx = c + Math.cos(a - Math.PI / 2) * s * w * 0.5;
      const ly = c + Math.sin(a - Math.PI / 2) * s * w * 0.5;
      const rx = c + Math.cos(a + Math.PI / 2) * s * w * 0.5;
      const ry = c + Math.sin(a + Math.PI / 2) * s * w * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(lx, ly);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      nibStyle(ctx, 2);
      if (k === 0) ctx.fill();
      else ctx.stroke();
    }
    ctx.font = `bold ${Math.round(s * 0.11)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', c, s * 0.035);
  });
}

/** A wax seal: the mark that says the canal is complete. Grey details tint darker than the wax. */
export function waxSealTexture(): THREE.CanvasTexture | null {
  return paint(256, (ctx, s) => {
    const c = s / 2;
    const rand = mulberry32(13);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = s * (0.4 + rand() * 0.04);
      const x = c + Math.cos(a) * r;
      const y = c + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.fill();
    ctx.strokeStyle = '#8a8a8a';
    ctx.lineWidth = 5;
    inkCircle(ctx, c, c, s * 0.3, 21);
    ctx.lineWidth = 3;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + Math.cos(a) * s * 0.22, c + Math.sin(a) * s * 0.22);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a8a8a';
    ctx.beginPath();
    ctx.arc(c, c, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A paper wash, mottled like watercolour on laid paper. Repeats. */
export function washTexture(): THREE.CanvasTexture | null {
  return paint(
    256,
    (ctx, s) => {
      const rand = mulberry32(31);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(150, 130, 100, ${0.03 + rand() * 0.07})`;
        ctx.fillRect(rand() * s, rand() * s, 1 + rand() * 3, 1 + rand() * 3);
      }
      for (let i = 0; i < 40; i++) {
        ctx.strokeStyle = `rgba(120, 100, 70, ${0.05 + rand() * 0.06})`;
        ctx.lineWidth = 1;
        const x = rand() * s;
        const y = rand() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 30);
        ctx.stroke();
      }
    },
    true,
  );
}

/** A small paper tag with a cross inked on it, for the survey stakes. */
export function tagTexture(): THREE.CanvasTexture | null {
  return paint(128, (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, s - 10, s - 10);
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(s * 0.28, s * 0.28);
    ctx.lineTo(s * 0.72, s * 0.72);
    ctx.moveTo(s * 0.72, s * 0.28);
    ctx.lineTo(s * 0.28, s * 0.72);
    ctx.stroke();
  });
}

/** A small circle with a dot: the ground mark at each station. */
export function stationTexture(): THREE.CanvasTexture | null {
  return paint(64, (ctx, s) => {
    nibStyle(ctx, 5);
    inkCircle(ctx, s / 2, s / 2, s * 0.34, 17);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A banner for the surveyor's staff at the dock: an inked star on paper. */
export function bannerTexture(): THREE.CanvasTexture | null {
  return paint(128, (ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, s - 10, s - 10);
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? s * 0.34 : s * 0.14;
      const x = s / 2 + Math.cos(a) * r;
      const y = s / 2 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  });
}

/** Width over height of a level bridge's drawing: as wide as its span, a quarter as deep. */
export const ELEVATION_ASPECT = 4;
/** The span the drawing's own heights below are given for. */
const DRAWN_SPAN = 10.8;
/** Heights over the foot of the paper, in units: the ground line, and the paper over the crown. */
export const GROUND_LINE = 0.432;
const HEADROOM = 0.324;
/** The parapet over the water, at a level bridge's crown and at its ends. */
const CROWN = 1.944;
const END = 0.918;
/** Over a cutting, how far the parapet always shows above the land, at the crown and the ends. */
const CROWN_PROUD = 0.5;
const END_PROUD = 0.35;

/** What a bridge's drawing is drawn for: its span, and the land's height at its ends, if any. */
export interface BridgeDrawing {
  span: number;
  ends?: DeckEnds;
}

const raised = ({ ends }: BridgeDrawing): boolean => !!ends && Math.max(ends.left, ends.right) > 0;

/** How high the parapet stands over the water: at the crown, and at the left and right ends. */
function parapetOf(d: BridgeDrawing): { crown: number; left: number; right: number } {
  const { left = 0, right = 0 } = d.ends ?? {};
  const crown = Math.max(CROWN, left + CROWN_PROUD, right + CROWN_PROUD);
  // The higher the land, the nearer the ends come to the crown, and the flatter the hump.
  const end = (land: number): number =>
    Math.max(land + END * Math.max(0, 1 - land / 2), land > 0 ? land + END_PROUD : 0);
  return { crown, left: end(left), right: end(right) };
}

/** How tall a bridge's drawing stands, in units, for its width. */
export const drawingHeight = (d: BridgeDrawing): number =>
  raised(d) ? GROUND_LINE + parapetOf(d).crown + HEADROOM : d.span / ELEVATION_ASPECT;

/** Where a standing bridge drawing is creased, as shares of its width from the left. */
export const ELEVATION_CREASES = [1 / 3, 2 / 3] as const;

/**
 * The outline of a humpbacked arch bridge seen from the side, in a canvas `w` wide and `h` deep:
 * the parapet rising to a crown over the arch, the foot of the bridge on the ground line, and the
 * arch opening. Over a cutting its ends stand higher, on the land, so the hump is flatter.
 */
function elevationOutline(w: number, h: number, d: BridgeDrawing) {
  const unit = w / d.span;
  // On level ground the whole drawing is scaled with its span.
  const tall = raised(d) ? unit : w / DRAWN_SPAN;
  const p = parapetOf(d);
  const ground = h - GROUND_LINE * tall;
  const y = (height: number): number => ground - height * tall;
  return {
    ground,
    crown: y(p.crown),
    // The drawing's left is to the right of the way the canal runs.
    endL: y(p.right),
    endR: y(p.left),
    // The opening is 1.9 either side of the centre and 1.5 high, as the masons build it.
    archX: 1.9 * unit,
    archY: Math.min(1.5 * unit, 1.458 * tall),
    m: w * 0.02,
    /** The depth of a level bridge's drawing, which the details are sized by. */
    scale: 2.7 * tall,
  };
}

type Outline = ReturnType<typeof elevationOutline>;

/** The curve of the parapet's top, or of a line `drop` below it, from end to end. */
function hump(ctx: CanvasRenderingContext2D, w: number, o: Outline, drop = 0): void {
  const end = (o.endL + o.endR) / 2;
  ctx.lineTo(o.m, o.endL + drop);
  ctx.quadraticCurveTo(w / 2, o.crown - (end - o.crown) * 0.4 + drop, w - o.m, o.endR + drop);
}

function parapetPath(ctx: CanvasRenderingContext2D, w: number, o: Outline): void {
  ctx.moveTo(o.m, o.ground);
  hump(ctx, w, o);
  ctx.lineTo(w - o.m, o.ground);
}

/**
 * The paper a bridge's elevation is drawn on, cut out round the bridge with a margin: white, for
 * tinting parchment.
 */
export function bridgePaperTexture(d: BridgeDrawing): THREE.CanvasTexture | null {
  const w = 1024;
  const h = Math.round((w * drawingHeight(d)) / d.span);
  return paint(
    w,
    (ctx) => {
      const o = elevationOutline(w, h, d);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineJoin = 'round';
      ctx.lineWidth = w * 0.035;
      ctx.beginPath();
      parapetPath(ctx, w, o);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      // The creases where the paper is folded: a pressed line with a soft shadow beside it and a
      // light ridge on the other side, wavering a little, as a fold pressed by hand.
      ctx.globalCompositeOperation = 'source-atop';
      const rand = mulberry32(23);
      for (const share of ELEVATION_CREASES) {
        const x0 = w * share;
        const shade = ctx.createLinearGradient(x0 - 14, 0, x0 + 14, 0);
        shade.addColorStop(0, 'rgba(0,0,0,0)');
        shade.addColorStop(0.45, 'rgba(90,70,40,0.22)');
        shade.addColorStop(0.5, 'rgba(90,70,40,0.3)');
        shade.addColorStop(0.62, 'rgba(255,255,255,0.9)');
        shade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(x0 - 14, 0, 28, h);
        const phase = rand() * 6;
        const line = (dx: number, colour: string, width: number): void => {
          ctx.strokeStyle = colour;
          ctx.lineWidth = width;
          ctx.beginPath();
          for (let y = 0; y <= h; y += 4) {
            const x = x0 + dx + Math.sin(y * 0.05 + phase) * 0.8 + Math.sin(y * 0.17) * 0.4;
            if (y === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };
        line(0, 'rgba(110,88,55,0.75)', 2.2);
        line(2.5, 'rgba(255,255,255,0.95)', 1.6);
        // Small cracks in the fibres along the fold.
        ctx.strokeStyle = 'rgba(110,88,55,0.45)';
        ctx.lineWidth = 1;
        for (let y = 6; y < h; y += 10 + rand() * 18) {
          const side = rand() < 0.5 ? -1 : 1;
          ctx.beginPath();
          ctx.moveTo(x0, y);
          ctx.lineTo(x0 + side * (3 + rand() * 5), y + (rand() - 0.5) * 4);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    false,
    h,
  );
}

/**
 * A bridge's elevation in ink, as a 1780s surveyor would draw it: parapet and string course, the
 * arch ring with its voussoirs, coursed stone in the spandrels, and hatched water under the arch.
 */
export function bridgeElevationTexture(d: BridgeDrawing): THREE.CanvasTexture | null {
  const w = 1024;
  const h = Math.round((w * drawingHeight(d)) / d.span);
  return paint(
    w,
    (ctx) => {
      const o = elevationOutline(w, h, d);
      const c = w / 2;
      const rand = mulberry32(11);
      nibStyle(ctx, 5);
      ctx.beginPath();
      parapetPath(ctx, w, o);
      ctx.stroke();
      // String course under the parapet.
      nibStyle(ctx, 2.5);
      ctx.beginPath();
      const drop = o.scale * 0.09;
      hump(ctx, w, o, drop);
      ctx.stroke();
      // The ground line, running on past the bridge's ends.
      nibStyle(ctx, 4);
      ctx.beginPath();
      ctx.moveTo(0, o.ground);
      ctx.lineTo(c - o.archX, o.ground);
      ctx.moveTo(c + o.archX, o.ground);
      ctx.lineTo(w, o.ground);
      ctx.stroke();
      // Arch ring: intrados, extrados and the voussoirs between.
      const ring = o.scale * 0.1;
      nibStyle(ctx, 4.5);
      ctx.beginPath();
      ctx.ellipse(c, o.ground, o.archX, o.archY, 0, Math.PI, 0);
      ctx.stroke();
      nibStyle(ctx, 2.5);
      ctx.beginPath();
      ctx.ellipse(c, o.ground, o.archX + ring, o.archY + ring, 0, Math.PI, 0);
      ctx.stroke();
      for (let k = 1; k < 13; k++) {
        const a = Math.PI + (k / 13) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(c + Math.cos(a) * o.archX, o.ground + Math.sin(a) * o.archY);
        ctx.lineTo(c + Math.cos(a) * (o.archX + ring), o.ground + Math.sin(a) * (o.archY + ring));
        ctx.stroke();
      }
      // Coursed stone in the spandrels: short broken strokes.
      nibStyle(ctx, 1.6);
      for (
        let y = o.ground - o.scale * 0.08;
        y > Math.min(o.endL, o.endR) + drop + 4;
        y -= o.scale * 0.08
      ) {
        for (const side of [-1, 1]) {
          if (y <= (side < 0 ? o.endL : o.endR) + drop + 4) continue;
          for (let x = o.m + 12; x < c - o.archX - ring - 10; x += 34 + rand() * 26) {
            const px = side < 0 ? x : w - x;
            ctx.beginPath();
            ctx.moveTo(px, y);
            ctx.lineTo(px + side * (16 + rand() * 14), y + (rand() - 0.5) * 2);
            ctx.stroke();
          }
        }
      }
      // Hatched water under the arch.
      nibStyle(ctx, 2);
      for (let k = 0; k < 4; k++) {
        const y = o.ground - 6 - k * 8;
        const half = o.archX * (0.8 - k * 0.12);
        ctx.beginPath();
        for (let x = -half; x <= half; x += 8) {
          const yy = y + Math.sin(x * 0.08 + k) * 1.5;
          if (x === -half) ctx.moveTo(c + x, yy);
          else ctx.lineTo(c + x, yy);
        }
        ctx.stroke();
      }
    },
    false,
    h,
  );
}

/** A paper tree's drawing, in tree units at scale 1: this wide and this tall, foot at the base. */
export const TREE_DRAWING = { width: 3.6, height: 4.2 };

/**
 * A tree in ink as a 1700s surveyor drew one in elevation, on parchment cut to its outline: a
 * scalloped crown with a smaller top, hatched on the shaded side, more densely for dark foliage,
 * a trunk of two strokes and a short ground line with a few tufts. Coloured, not tinted: `ink`
 * and `paper` are CSS colours. Transparent outside the cut.
 */
export function treeDrawingTexture(
  dark: boolean,
  colours: { ink: string; paper: string },
): THREE.CanvasTexture | null {
  const w = 256;
  const h = Math.round((w * TREE_DRAWING.height) / TREE_DRAWING.width);
  const k = w / TREE_DRAWING.width;
  const px = (x: number): number => (x + TREE_DRAWING.width / 2) * k;
  const py = (y: number): number => h - y * k;
  // The crown and its top, as on the 3D tree: centres and radii in tree units.
  const blobs = [
    { x: 0, y: 2.0, r: 1.35, sy: 0.85, seed: 3 },
    { x: 0.12, y: 2.9, r: 0.9, sy: 1, seed: 5 },
  ];
  // A scalloped outline: a circle with a bump every few degrees, as a nib draws foliage.
  const scallop = (
    ctx: CanvasRenderingContext2D,
    b: (typeof blobs)[number],
    grow: number,
  ): void => {
    const rand = mulberry32(b.seed);
    const bumps = 14;
    ctx.moveTo(px(b.x + b.r + grow), py(b.y));
    for (let i = 0; i < bumps; i++) {
      const a0 = (i / bumps) * Math.PI * 2;
      const a1 = ((i + 1) / bumps) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const out = b.r * (1.12 + rand() * 0.08) + grow;
      const r1 = b.r + grow;
      ctx.quadraticCurveTo(
        px(b.x + Math.cos(am) * out),
        py(b.y + Math.sin(am) * out * b.sy),
        px(b.x + Math.cos(a1) * r1),
        py(b.y + Math.sin(a1) * r1 * b.sy),
      );
    }
    ctx.closePath();
  };
  const trunk = (ctx: CanvasRenderingContext2D, grow: number): void => {
    ctx.rect(px(-0.16 - grow), py(1.4), (0.32 + grow * 2) * k, 1.4 * k);
  };
  return paint(
    w,
    (ctx) => {
      const crown = (grow: number): void => {
        ctx.beginPath();
        for (const b of blobs) scallop(ctx, b, grow);
      };
      // The paper, cut a little outside the drawing.
      ctx.fillStyle = colours.paper;
      crown(0.16);
      ctx.fill();
      ctx.beginPath();
      trunk(ctx, 0.16);
      ctx.fill();
      ctx.fillRect(px(-0.75), py(0.22), 1.5 * k, 0.22 * k);
      ctx.strokeStyle = colours.ink;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // One outline round crown and top together: stroke both, then paper over the inside, which
      // leaves the outer half of the line and wipes where they overlap.
      ctx.lineWidth = 16;
      crown(0);
      ctx.stroke();
      ctx.fillStyle = colours.paper;
      crown(0);
      ctx.fill();
      // Hatching on the shaded side, on a sheet of its own so the lit side can be wiped clean:
      // the light comes from the upper left.
      const sheet = document.createElement('canvas');
      sheet.width = w;
      sheet.height = h;
      const hc = sheet.getContext('2d');
      if (hc) {
        hc.strokeStyle = colours.ink;
        hc.lineCap = 'round';
        hc.lineWidth = 4;
        const step = dark ? 8 : 11;
        for (let d = -h; d < w + h; d += step) {
          hc.beginPath();
          hc.moveTo(d, 0);
          hc.lineTo(d - h, h);
          hc.stroke();
        }
        hc.globalCompositeOperation = 'destination-out';
        const lit = hc.createRadialGradient(px(-0.55), py(2.7), 0, px(-0.55), py(2.7), 1.25 * k);
        lit.addColorStop(0, 'rgba(0,0,0,1)');
        lit.addColorStop(0.5, 'rgba(0,0,0,1)');
        lit.addColorStop(1, 'rgba(0,0,0,0)');
        hc.fillStyle = lit;
        hc.fillRect(0, 0, w, h);
        ctx.save();
        crown(0);
        ctx.clip();
        ctx.drawImage(sheet, 0, 0);
        ctx.restore();
      }
      // The trunk: two strokes flaring at the foot, and one for the bark.
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px(-0.22), py(0.04));
      ctx.quadraticCurveTo(px(-0.1), py(0.2), px(-0.1), py(1.05));
      ctx.moveTo(px(0.22), py(0.04));
      ctx.quadraticCurveTo(px(0.1), py(0.2), px(0.1), py(1.05));
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px(0.03), py(0.25));
      ctx.lineTo(px(0.02), py(0.85));
      ctx.stroke();
      // The ground, and a few tufts of grass.
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(px(-0.7), py(0.04));
      ctx.lineTo(px(0.7), py(0.04));
      ctx.stroke();
      ctx.lineWidth = 2;
      for (const x of [-0.55, -0.4, 0.38, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(px(x), py(0.04));
        ctx.lineTo(px(x - 0.05), py(0.17));
        ctx.moveTo(px(x), py(0.04));
        ctx.lineTo(px(x + 0.04), py(0.16));
        ctx.stroke();
      }
    },
    false,
    h,
  );
}

/**
 * A paper flower's drawing, in flower units at size 1: this wide and this tall, foot at the base.
 * The bloom's centre is `bloomY` up and its petals reach `bloomR` from it, as on the 3D flower.
 */
export const FLOWER_DRAWING = { width: 0.36, height: 0.5, bloomY: 0.35, bloomR: 0.095 };

/**
 * A wildflower in ink as a 1700s surveyor or botanist drew one: a stem with two leaves, a bloom of
 * five petals laid over with a pale wash of the flower's own colour (`wash`, a CSS colour), a
 * little hatching on the shaded side and a short ground line, on parchment cut to its outline.
 * Transparent outside the cut.
 */
export function flowerDrawingTexture(
  wash: string,
  colours: { ink: string; paper: string },
): THREE.CanvasTexture | null {
  const { width, height, bloomY, bloomR } = FLOWER_DRAWING;
  const w = 128;
  const h = Math.round((w * height) / width);
  const k = w / width;
  const px = (x: number): number => (x + width / 2) * k;
  const py = (y: number): number => h - y * k;
  const petals = 5;
  const petalR = bloomR * 0.5;
  const petalAt = bloomR - petalR;
  // Each leaf: where it joins the stem, which way it points, and its length.
  const leaves = [
    { y: 0.1, dir: -1, len: 0.11 },
    { y: 0.18, dir: 1, len: 0.09 },
  ];
  const bloom = (ctx: CanvasRenderingContext2D, grow: number): void => {
    ctx.beginPath();
    for (let i = 0; i < petals; i++) {
      const a = Math.PI / 2 + (i / petals) * Math.PI * 2;
      const cx = px(Math.cos(a) * petalAt);
      const cy = py(bloomY + Math.sin(a) * petalAt);
      ctx.moveTo(cx + (petalR + grow) * k, cy);
      ctx.arc(cx, cy, (petalR + grow) * k, 0, Math.PI * 2);
    }
  };
  const leaf = (ctx: CanvasRenderingContext2D, l: (typeof leaves)[number], grow: number): void => {
    const tipX = px(l.dir * l.len);
    const tipY = py(l.y + l.len * 0.6);
    const g = grow * k;
    ctx.moveTo(px(0), py(l.y));
    ctx.quadraticCurveTo(
      px(l.dir * l.len * 0.5),
      py(l.y + l.len * 0.05) + g,
      tipX + l.dir * g,
      tipY,
    );
    ctx.quadraticCurveTo(px(l.dir * l.len * 0.35), py(l.y + l.len * 0.65) - g, px(0), py(l.y));
  };
  const stem = (ctx: CanvasRenderingContext2D): void => {
    ctx.beginPath();
    ctx.moveTo(px(0), py(0.01));
    ctx.quadraticCurveTo(px(0.02), py(bloomY * 0.5), px(0), py(bloomY - bloomR * 0.4));
  };
  return paint(
    w,
    (ctx) => {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // The paper, cut a little outside the drawing.
      ctx.fillStyle = colours.paper;
      ctx.strokeStyle = colours.paper;
      bloom(ctx, 0.022);
      ctx.fill();
      ctx.lineWidth = 0.05 * k;
      stem(ctx);
      ctx.stroke();
      ctx.beginPath();
      for (const l of leaves) leaf(ctx, l, 0.02);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(px(-0.1), py(0.035), 0.2 * k, 0.035 * k);
      ctx.strokeStyle = colours.ink;
      // One outline round the petals together: stroke them all, then paper and wash over the
      // inside, which keeps the outer half of the line and wipes where petals overlap.
      ctx.lineWidth = 5;
      bloom(ctx, 0);
      ctx.stroke();
      ctx.fillStyle = colours.paper;
      bloom(ctx, 0);
      ctx.fill();
      // The wash, paler than the flower.
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = wash;
      ctx.fill();
      ctx.restore();
      // Hatching on the shaded side of the bloom: the light comes from the upper left.
      ctx.save();
      bloom(ctx, 0);
      ctx.clip();
      ctx.lineWidth = 1.5;
      for (let d = 0; d < bloomR * 2.4; d += 0.016) {
        ctx.beginPath();
        ctx.moveTo(px(d), py(bloomY + bloomR * 1.2));
        ctx.lineTo(px(d - bloomR * 1.2), py(bloomY - bloomR * 1.2));
        ctx.stroke();
      }
      ctx.restore();
      // The heart of the bloom.
      ctx.fillStyle = colours.ink;
      ctx.beginPath();
      ctx.arc(px(0), py(bloomY), bloomR * 0.22 * k, 0, Math.PI * 2);
      ctx.fill();
      // Stem, leaves with a vein each, and the ground.
      ctx.lineWidth = 3;
      stem(ctx);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const l of leaves) leaf(ctx, l, 0);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (const l of leaves) {
        ctx.beginPath();
        ctx.moveTo(px(0), py(l.y));
        ctx.lineTo(px(l.dir * l.len * 0.8), py(l.y + l.len * 0.45));
        ctx.stroke();
      }
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px(-0.09), py(0.012));
      ctx.lineTo(px(0.09), py(0.012));
      ctx.stroke();
    },
    false,
    h,
  );
}

/**
 * The undo button's scrap of parchment, painted into `ctx` (a square canvas `s` across): a small
 * torn piece of paper, a little askew, mottled like the survey's paper, in `paper` (a CSS colour).
 * Transparent outside the tear.
 */
export function drawUndoPaper(ctx: CanvasRenderingContext2D, s: number, paper: string): void {
  const rand = mulberry32(41);
  const c = s / 2;
  const tilt = -0.06;
  // A square with soft corners, its edges torn into short ragged steps.
  const edge: Array<[number, number]> = [];
  const half = s * 0.4;
  const corners: Array<[number, number]> = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half],
  ];
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = corners[k] as [number, number];
    const [bx, by] = corners[(k + 1) % 4] as [number, number];
    const steps = 14;
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      // Round the corners in a little.
      const inset = Math.max(0, 1 - Math.min(t, 1 - t) * 8) * s * 0.035;
      const nx = -(by - ay) / (half * 2);
      const ny = (bx - ax) / (half * 2);
      const tear = (rand() - 0.5) * s * 0.022 - inset;
      edge.push([ax + (bx - ax) * t - nx * tear, ay + (by - ay) * t - ny * tear]);
    }
  }
  const at = ([x, y]: [number, number]): [number, number] => [
    c + x * Math.cos(tilt) - y * Math.sin(tilt),
    c + x * Math.sin(tilt) + y * Math.cos(tilt),
  ];
  const outline = (): void => {
    ctx.beginPath();
    edge.forEach((p, i) => {
      const [x, y] = at(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  // A soft shadow under the paper, so it lifts off the world behind.
  ctx.save();
  ctx.shadowColor = 'rgba(43, 32, 21, 0.28)';
  ctx.shadowBlur = s * 0.05;
  ctx.shadowOffsetY = s * 0.015;
  ctx.fillStyle = paper;
  outline();
  ctx.fill();
  ctx.restore();
  // Mottling and fibres, kept inside the tear.
  ctx.save();
  outline();
  ctx.clip();
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(150, 130, 100, ${0.04 + rand() * 0.08})`;
    const r = s * (0.004 + rand() * 0.012);
    ctx.fillRect(rand() * s, rand() * s, r, r);
  }
  ctx.lineWidth = Math.max(1, s * 0.006);
  for (let i = 0; i < 10; i++) {
    ctx.strokeStyle = `rgba(120, 100, 70, ${0.06 + rand() * 0.06})`;
    const x = rand() * s;
    const y = rand() * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * s * 0.2, y + (rand() - 0.5) * s * 0.2);
    ctx.stroke();
  }
  // The torn edge darkens a little, as old paper does.
  const rim = ctx.createRadialGradient(c, c, s * 0.25, c, c, s * 0.52);
  rim.addColorStop(0, 'rgba(120, 90, 50, 0)');
  rim.addColorStop(1, 'rgba(120, 90, 50, 0.22)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, s, s);
  ctx.restore();
}

/**
 * The undo button's mark, painted into `ctx` (a square canvas `s` across) in `ink` (a CSS
 * colour): an arrow drawn with a quill, curling up and back over itself, its line swelling and
 * thinning as a nib does, ending in an open arrowhead. Transparent elsewhere.
 */
export function drawUndoArrow(ctx: CanvasRenderingContext2D, s: number, ink: string): void {
  const c = s / 2;
  const r = s * 0.2;
  // The curl: from low on the right, up over the top and round to the lower left.
  const from = Math.PI * 0.8;
  const to = -Math.PI * 0.62;
  const cx = c;
  const cy = c + s * 0.03;
  // Angles run clockwise from the top: 0 is the top, π the bottom.
  const point = (a: number): [number, number] => [
    cx + Math.sin(a) * r * 1.05,
    cy - Math.cos(a) * r,
  ];
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const steps = 48;
  let [px, py] = point(from);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const [x, y] = point(from + (to - from) * t);
    // A broad nib held at an angle: wide across the downstroke, fine at the ends.
    const dir = Math.atan2(y - py, x - px);
    const broad = Math.abs(Math.sin(dir - Math.PI * 0.25));
    const taper = Math.min(1, t * 6, (1 - t) * 4 + 0.5);
    ctx.lineWidth = s * (0.018 + broad * 0.028) * taper;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
    px = x;
    py = y;
  }
  // The arrowhead at the curl's end, pointing on along it: two strokes, open like a chevron.
  const [ex, ey] = point(to);
  const [bx, by] = point(to + 0.08);
  const ahead = Math.atan2(ey - by, ex - bx);
  const len = s * 0.14;
  ctx.lineWidth = s * 0.038;
  ctx.beginPath();
  ctx.moveTo(ex + Math.cos(ahead + 2.5) * len, ey + Math.sin(ahead + 2.5) * len);
  ctx.lineTo(ex + Math.cos(ahead) * s * 0.012, ey + Math.sin(ahead) * s * 0.012);
  ctx.lineTo(ex + Math.cos(ahead - 2.4) * len * 0.9, ey + Math.sin(ahead - 2.4) * len * 0.9);
  ctx.stroke();
}
