import * as THREE from 'three';
import { mulberry32 } from '../core/noise';

/**
 * The compass's painted faces. There is no environment map in the game, so the brass's shine is
 * painted on. Each returns null where there is no DOM, such as in tests.
 */
function canvas(size: number): [CanvasRenderingContext2D, THREE.CanvasTexture] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return [ctx, tex];
}

const INK = '#3a2710';

/** A burnished brass dial: an engraved eight-point rose, degree ticks and a blued needle. */
export function brassDialTexture(): THREE.CanvasTexture | null {
  const made = canvas(512);
  if (!made) return null;
  const [ctx, tex] = made;
  const c = 256;
  const circle = (r: number): void => {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
  };
  const brass = ctx.createRadialGradient(190, 170, 20, c, c, 260);
  brass.addColorStop(0, '#ffe7a3');
  brass.addColorStop(0.45, '#d6a84a');
  brass.addColorStop(1, '#8d6422');
  ctx.fillStyle = brass;
  circle(256);
  ctx.fill();
  // A bright sweep of burnish, and fine turned rings.
  const sheen = ctx.createLinearGradient(60, 40, 440, 470);
  sheen.addColorStop(0.2, 'rgba(255,248,215,0.55)');
  sheen.addColorStop(0.42, 'rgba(255,248,215,0)');
  sheen.addColorStop(0.68, 'rgba(255,248,215,0.28)');
  sheen.addColorStop(0.85, 'rgba(255,248,215,0)');
  ctx.fillStyle = sheen;
  circle(256);
  ctx.fill();
  const rand = mulberry32(17);
  for (let r = 30; r < 250; r += 5) {
    ctx.strokeStyle = `rgba(90,60,15,${0.04 + rand() * 0.08})`;
    ctx.lineWidth = 1.5;
    circle(r);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  for (const [r, w] of [
    [238, 8],
    [196, 4],
  ] as const) {
    ctx.lineWidth = w;
    circle(r);
    ctx.stroke();
  }
  for (let k = 0; k < 32; k++) {
    const a = (k * Math.PI) / 16;
    ctx.lineWidth = k % 4 === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 200, c + Math.sin(a) * 200);
    ctx.lineTo(c + Math.cos(a) * 234, c + Math.sin(a) * 234);
    ctx.stroke();
  }
  // The rose: each point split into a dark half and a pale half.
  const point = (a: number, long: number, wide: number): void => {
    for (const side of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(c, c);
      ctx.lineTo(c + Math.cos(a) * long, c + Math.sin(a) * long);
      ctx.lineTo(c + Math.cos(a + side * 0.62) * wide, c + Math.sin(a + side * 0.62) * wide);
      ctx.closePath();
      ctx.fillStyle = side > 0 ? '#6b4815' : '#f7dc94';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  };
  for (let k = 0; k < 4; k++) point(Math.PI / 4 + (k * Math.PI) / 2, 130, 52);
  for (let k = 0; k < 4; k++) point((k * Math.PI) / 2, 188, 66);
  // The needle, north of blued steel and south of ivory.
  const turn = -0.42;
  for (const [a, fill] of [
    [turn - Math.PI / 2, '#20324f'],
    [turn + Math.PI / 2, '#f3ead2'],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 180, c + Math.sin(a) * 180);
    ctx.lineTo(c + Math.cos(a + Math.PI / 2) * 30, c + Math.sin(a + Math.PI / 2) * 30);
    ctx.lineTo(c + Math.cos(a - Math.PI / 2) * 30, c + Math.sin(a - Math.PI / 2) * 30);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  return tex;
}

/** Cream chalk, thick but broken, as rubbed round a stone rim. */
export function chalkTexture(): THREE.CanvasTexture | null {
  const made = canvas(256);
  if (!made) return null;
  const [ctx, tex] = made;
  ctx.fillStyle = '#fbf3dc';
  ctx.fillRect(0, 0, 256, 256);
  const rand = mulberry32(29);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = `rgba(150,135,105,${0.08 + rand() * 0.22})`;
    ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 3, 1 + rand() * 3);
  }
  return tex;
}
