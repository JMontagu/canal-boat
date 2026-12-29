import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import { getMaterials } from './materials';
import { sunlit } from './sunlit';

/** Pixels square, and the world units one tile covers. */
const SIZE = 512;
const TILE = 2;
const PX = SIZE / TILE;

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

function tile(seed: number, draw: (ctx: Ctx, rand: Rand) => void): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, mulberry32(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.repeat.set(1 / TILE, 1 / TILE);
  return tex;
}

/** Soft blotches and grit, the grain of a weathered stone, within the box. */
function mottle(ctx: Ctx, rand: Rand, x: number, y: number, w: number, h: number): void {
  const count = Math.ceil((w * h) / 90);
  for (let i = 0; i < count; i++) {
    const tone = rand() < 0.5 ? '55,50,42' : '232,224,205';
    ctx.fillStyle = `rgba(${tone},${0.04 + rand() * 0.1})`;
    ctx.beginPath();
    const r = 1 + rand() * rand() * 9;
    ctx.ellipse(x + rand() * w, y + rand() * h, r, r * (0.5 + rand() * 0.5), 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Greys, browns and buffs, as a wall of local stone is never one colour. */
const STONES = ['#9b9384', '#8a8478', '#a79a82', '#7d776c', '#948873', '#b0a790'];

/** Coursed rubble: courses of uneven height, blocks of uneven length with ragged edges. */
function rubble(): THREE.CanvasTexture | null {
  return tile(41, (ctx, rand) => {
    ctx.fillStyle = '#bab09b';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const heights: number[] = [];
    for (let left = SIZE; left > 0;) {
      let h = Math.round((0.11 + rand() * 0.1) * PX);
      if (left - h < 0.11 * PX) h = left;
      heights.push(h);
      left -= h;
    }
    let y = 0;
    for (const h of heights) {
      const start = rand() * SIZE;
      for (let done = 0; done < SIZE;) {
        let w = Math.round((0.16 + rand() * 0.34) * PX);
        if (SIZE - done - w < 0.16 * PX) w = SIZE - done;
        const colour = STONES[Math.floor(rand() * STONES.length)] as string;
        const j = (): number => rand() * 4;
        // Twice, a tile apart, so a block running off the right edge comes back at the left.
        const x = (start + done) % SIZE;
        const corners = [
          [2 + j(), 2 + j()],
          [w * 0.5, 1 + j()],
          [w - 2 - j(), 2 + j()],
          [w - 2 - j(), h - 2 - j()],
          [w * 0.5, h - 1 - j()],
          [2 + j(), h - 2 - j()],
        ] as const;
        for (const at of [x, x - SIZE]) {
          ctx.fillStyle = colour;
          ctx.beginPath();
          for (const [cx, cy] of corners) ctx.lineTo(at + cx, y + cy);
          ctx.closePath();
          ctx.fill();
        }
        mottle(ctx, rand, x + 3, y + 3, w - 6, h - 6);
        done += w;
      }
      y += h;
    }
  });
}

/** Dressed stone: one smooth face, as the joints between such stones are built, not painted. */
function dressed(): THREE.CanvasTexture | null {
  return tile(57, (ctx, rand) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    mottle(ctx, rand, 0, 0, SIZE, SIZE);
  });
}

/** Dressed stone laid end to end along a coping: an upright joint every so often. */
function coping(): THREE.CanvasTexture | null {
  return tile(63, (ctx, rand) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    mottle(ctx, rand, 0, 0, SIZE, SIZE);
    ctx.fillStyle = 'rgba(60,52,40,0.55)';
    for (let x = 0; x < SIZE; x += SIZE / 4) ctx.fillRect(x, 0, 4, SIZE);
  });
}

export interface StoneMaterials {
  /** The walls of a stone bridge. */
  rubble: THREE.MeshStandardMaterial;
  /** The arch ring's stones, in two tones turn about, so each one shows. */
  ring: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  dressed: THREE.MeshStandardMaterial;
  coping: THREE.MeshStandardMaterial;
  mortar: THREE.MeshStandardMaterial;
  brickMortar: THREE.MeshStandardMaterial;
  /** The arch ring of a brick bridge, in two firings. */
  brickRing: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
}

let cache: StoneMaterials | null = null;

export function stoneMaterials(): StoneMaterials {
  if (cache) return cache;
  getMaterials(); // the shared painted light, set up once
  const plain = dressed();
  const make = (color: string, map: THREE.Texture | null): THREE.MeshStandardMaterial =>
    sunlit(new THREE.MeshStandardMaterial({ map, color, roughness: 1, side: THREE.DoubleSide }));
  cache = {
    rubble: make('#f2ece0', rubble()),
    ring: [make('#b9ab90', plain), make('#a39678', plain)],
    dressed: make('#c4b89e', plain),
    coping: make('#c4b89e', coping()),
    mortar: make('#6f6758', null),
    brickRing: [make('#e08a66', plain), make('#c46e52', plain)],
    brickMortar: make('#c9b99c', null),
  };
  return cache;
}
