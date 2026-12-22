import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import { sunlit } from './sunlit';

/** A tiling texture painted on a canvas. Returns null where there is no DOM, such as in tests. */
function paint(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // One tile covers two world units.
  tex.repeat.set(0.5, 0.5);
  return tex;
}

const shade = (base: [number, number, number], k: number): string =>
  `rgb(${Math.round(base[0] * k)}, ${Math.round(base[1] * k)}, ${Math.round(base[2] * k)})`;

/** Coursed rubble masonry: rows of uneven blocks with dark mortar joints. */
export function stoneTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(11);
    ctx.fillStyle = '#6a6254';
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 60;
      while (x < size) {
        const w = 54 + rand() * 56;
        ctx.fillStyle = shade([186, 174, 152], 0.86 + rand() * 0.24);
        ctx.fillRect(x + 1.5, r * rowH + 1.5, w - 3, rowH - 3);
        for (let k = 0; k < 14; k++) {
          ctx.fillStyle = `rgba(${rand() < 0.5 ? '70,62,50' : '230,220,200'}, ${0.05 + rand() * 0.08})`;
          ctx.fillRect(x + rand() * w, r * rowH + rand() * rowH, 2 + rand() * 4, 2 + rand() * 3);
        }
        x += w;
      }
    }
  });
}

/** Vertical timber planks with grain. */
export function timberTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(23);
    const plank = 32;
    for (let x = 0; x < size; x += plank) {
      ctx.fillStyle = shade([142, 108, 72], 0.8 + rand() * 0.35);
      ctx.fillRect(x, 0, plank, size);
      for (let g = 0; g < 9; g++) {
        ctx.strokeStyle = `rgba(60, 40, 22, ${0.1 + rand() * 0.12})`;
        ctx.lineWidth = 1;
        const gx = x + 3 + rand() * (plank - 6);
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + (rand() - 0.5) * 3, size);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30, 20, 10, 0.55)';
      ctx.fillRect(x, 0, 1.5, size);
    }
  });
}

/** Cream plaster with a dark oak frame: studs, rails and braces, as on a Tudor house. */
export function timberFrameTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(41);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(120, 105, 80, ${0.03 + rand() * 0.05})`;
      ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 3, 1 + rand() * 3);
    }
    ctx.fillStyle = '#3b2a1c';
    const beam = 16;
    ctx.fillRect(0, 0, size, beam);
    ctx.fillRect(0, size - beam, size, beam);
    ctx.fillRect(0, size / 2 - beam / 2, size, beam);
    for (const x of [0, size / 3, (size * 2) / 3, size - beam]) ctx.fillRect(x, 0, beam, size);
    ctx.strokeStyle = '#3b2a1c';
    ctx.lineWidth = 13;
    for (const [x0, y0, x1, y1] of [
      [size / 3, size / 2, 0, size - beam],
      [(size * 2) / 3, size / 2, size, size - beam],
      [size / 3, size / 2, (size * 2) / 3, beam],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x0 as number, y0 as number);
      ctx.lineTo(x1 as number, y1 as number);
      ctx.stroke();
    }
  });
}

/** Rows of clay roof tiles. */
export function tileTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(53);
    const rows = 12;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 10;
      const w = size / cols;
      for (let c = -1; c < cols; c++) {
        const x = c * w + (r % 2 ? w / 2 : 0);
        ctx.fillStyle = shade([176, 92, 66], 0.85 + rand() * 0.3);
        ctx.beginPath();
        ctx.moveTo(x, r * rowH);
        ctx.lineTo(x + w, r * rowH);
        ctx.lineTo(x + w, r * rowH + rowH * 0.6);
        ctx.arc(x + w / 2, r * rowH + rowH * 0.6, w / 2, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(50, 20, 10, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  });
}

/** A thatch of straw, in rough combed streaks. */
export function thatchTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(67);
    ctx.fillStyle = '#cdb27a';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 520; i++) {
      ctx.strokeStyle = shade([150, 118, 64], 0.7 + rand() * 0.6);
      ctx.lineWidth = 1 + rand() * 2;
      const x = rand() * size;
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 4, y + 14 + rand() * 26);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(60, 40, 15, 0.35)';
    ctx.lineWidth = 3;
    for (let y = 32; y < size; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 4);
      ctx.stroke();
    }
  });
}

/** Courses of red brick, for chimneys. */
export function brickTexture(): THREE.CanvasTexture | null {
  return paint((ctx, size) => {
    const rand = mulberry32(79);
    ctx.fillStyle = '#5a4033';
    ctx.fillRect(0, 0, size, size);
    const rowH = size / 16;
    for (let r = 0; r < 16; r++) {
      let x = r % 2 ? -size / 16 : 0;
      while (x < size) {
        const w = size / 8;
        ctx.fillStyle = shade([156, 74, 52], 0.8 + rand() * 0.4);
        ctx.fillRect(x + 1.5, r * rowH + 1.5, w - 3, rowH - 3);
        x += w;
      }
    }
  });
}

export interface Materials {
  /** Stone with per-vertex colour, for the lined canal banks. */
  bank: THREE.MeshStandardMaterial;
  /** Plain stone, for the quay and bridges. */
  stone: THREE.MeshStandardMaterial;
  timber: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  lamp: THREE.MeshStandardMaterial;
  /** Village building materials. */
  plaster: THREE.MeshStandardMaterial;
  tile: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  leafDark: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
}

let cache: Materials | null = null;

export function getMaterials(): Materials {
  if (cache) return cache;
  const stoneTex = stoneTexture();
  const woodTex = timberTexture();
  cache = {
    bank: new THREE.MeshStandardMaterial({
      map: stoneTex,
      vertexColors: true,
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    stone: new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: '#cfc5b0',
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    timber: new THREE.MeshStandardMaterial({ map: woodTex, color: '#d8c3a5', roughness: 0.9 }),
    darkTimber: new THREE.MeshStandardMaterial({ map: woodTex, color: '#8f7458', roughness: 0.9 }),
    iron: new THREE.MeshStandardMaterial({ color: '#27282b', roughness: 0.55, metalness: 0.35 }),
    lamp: new THREE.MeshStandardMaterial({
      color: '#ffe2a0',
      emissive: '#ffcf70',
      emissiveIntensity: 0.9,
    }),
    plaster: new THREE.MeshStandardMaterial({
      map: timberFrameTexture(),
      color: '#efe4c8',
      roughness: 1,
    }),
    tile: new THREE.MeshStandardMaterial({
      map: tileTexture(),
      color: '#e6c0a8',
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    thatch: new THREE.MeshStandardMaterial({
      map: thatchTexture(),
      color: '#d8c08c',
      roughness: 1,
      side: THREE.DoubleSide,
    }),
    brick: new THREE.MeshStandardMaterial({ map: brickTexture(), color: '#e0a890', roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#1e2a36',
      roughness: 0.3,
      emissive: '#ffcf80',
      emissiveIntensity: 0.12,
    }),
    leaf: new THREE.MeshStandardMaterial({ color: '#5f8c46', roughness: 1, flatShading: true }),
    leafDark: new THREE.MeshStandardMaterial({ color: '#46703a', roughness: 1, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1, flatShading: true }),
  };
  for (const m of Object.values(cache) as THREE.MeshStandardMaterial[]) sunlit(m);
  return cache;
}
