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
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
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
