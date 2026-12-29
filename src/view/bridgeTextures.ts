import * as THREE from 'three';
import { mulberry32 } from '../core/noise';
import { getMaterials } from './materials';
import { sunlit } from './sunlit';

/** Pixels square, and the world units one tile covers. */
const SIZE = 512;
const TILE = 2;
const PX = SIZE / TILE;
/** How deeply the joints of a wall seem cut, to the light: the slope of a joint's edge. */
const RELIEF = 3;

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

function tile(
  seed: number,
  draw: (ctx: Ctx, rand: Rand) => void,
  space: THREE.ColorSpace = THREE.SRGBColorSpace,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, mulberry32(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = space;
  tex.anisotropy = 8;
  tex.repeat.set(1 / TILE, 1 / TILE);
  return tex;
}

/**
 * Which way a surface of these heights faces, texel by texel. Worked out here, once, it is smoothed
 * with distance and slant like any picture; a slope found on screen turns to noise on a steep view.
 */
function normals(heights: THREE.CanvasTexture | null): THREE.DataTexture | null {
  if (!heights) return null;
  const ctx = (heights.image as HTMLCanvasElement).getContext('2d') as Ctx;
  const from = ctx.getImageData(0, 0, SIZE, SIZE).data;
  const at = (x: number, y: number): number =>
    (from[(((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)) * 4] as number) / 255;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      // The canvas runs down and the texture up, so the rows are turned over.
      const row = SIZE - 1 - y;
      const nx = (at(x - 1, row) - at(x + 1, row)) * RELIEF;
      const ny = (at(x, row + 1) - at(x, row - 1)) * RELIEF;
      const long = Math.hypot(nx, ny, 1);
      data.set(
        [(nx / long) * 127.5 + 127.5, (ny / long) * 127.5 + 127.5, 127.5 / long + 127.5, 255],
        (y * SIZE + x) * 4,
      );
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.repeat.set(1 / TILE, 1 / TILE);
  tex.needsUpdate = true;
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
function rubble(height = false): THREE.CanvasTexture | null {
  const draw = (ctx: Ctx, rand: Rand): void => {
    // As heights the same wall is drawn white where it stands out and black in its joints.
    ctx.fillStyle = height ? '#000000' : '#bab09b';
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
          ctx.fillStyle = height ? '#c8c8c8' : colour;
          ctx.filter = height ? 'blur(3px)' : 'none';
          ctx.beginPath();
          for (const [cx, cy] of corners) ctx.lineTo(at + cx, y + cy);
          ctx.closePath();
          ctx.fill();
          ctx.filter = 'none';
        }
        mottle(ctx, rand, x + 3, y + 3, w - 6, h - 6);
        done += w;
      }
      y += h;
    }
  };
  return tile(41, draw, height ? THREE.NoColorSpace : THREE.SRGBColorSpace);
}

/** A shade of a `#rrggbb` colour, `k` times as light. */
const shade = (hex: string, k: number): string =>
  `#${[1, 3, 5]
    .map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
const LIME = '#c9b99c';

/** Courses of brick, breaking joint, in pale lime mortar; or their heights, joints raked back. */
function brickwork(brick: string, height = false): THREE.CanvasTexture | null {
  // Here and there one is burnt darker.
  const dark = shade(brick, 0.68);
  const draw = (ctx: Ctx, rand: Rand): void => {
    ctx.fillStyle = height ? '#000000' : LIME;
    ctx.fillRect(0, 0, SIZE, SIZE);
    const h = SIZE / 16;
    const w = SIZE / 8;
    for (let r = 0; r < 16; r++) {
      for (let x = r % 2 ? -w / 2 : 0; x < SIZE; x += w) {
        const colour = rand() < 0.09 ? dark : brick;
        const light = (rand() - 0.5) * 0.24;
        // Each brick stands a little proud of or back from its neighbours.
        const stands = Math.round(200 + light * 300);
        // The brick that runs off one edge comes back at the other.
        for (const at of x < 0 ? [x, x + SIZE] : [x]) {
          ctx.filter = height ? 'blur(2px)' : 'none';
          ctx.fillStyle = height ? `rgb(${stands},${stands},${stands})` : colour;
          ctx.fillRect(at + 2, r * h + 2, w - 4, h - 4);
          ctx.filter = 'none';
          if (height) continue;
          ctx.fillStyle = light > 0 ? `rgba(255,220,180,${light})` : `rgba(40,10,0,${-light})`;
          ctx.fillRect(at + 2, r * h + 2, w - 4, h - 4);
        }
      }
    }
  };
  return tile(79, draw, height ? THREE.NoColorSpace : THREE.SRGBColorSpace);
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
}

export interface BrickMaterials {
  /** The walls of a brick bridge. */
  wall: THREE.MeshStandardMaterial;
  /** Its arch ring: the walls' own brick in two shades, and a darker one. */
  ring: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
}

const make = (
  color: string,
  map: THREE.Texture | null,
  normalMap: THREE.Texture | null = null,
): THREE.MeshStandardMaterial =>
  sunlit(
    new THREE.MeshStandardMaterial({
      map,
      normalMap,
      color,
      roughness: 1,
      side: THREE.DoubleSide,
    }),
  );

let cache: StoneMaterials | null = null;
let plain: THREE.Texture | null = null;

export function stoneMaterials(): StoneMaterials {
  if (cache) return cache;
  getMaterials(); // the shared painted light, set up once
  plain = dressed();
  cache = {
    rubble: make('#f2ece0', rubble(), normals(rubble(true))),
    ring: [make('#b9ab90', plain), make('#a39678', plain)],
    dressed: make('#c4b89e', plain),
    coping: make('#c4b89e', coping()),
    mortar: make('#6f6758', null),
    brickMortar: make(LIME, null),
  };
  return cache;
}

let brickCache: { colour: string; set: BrickMaterials } | null = null;

/** The materials of brick in this colour. Only the latest colour's are kept. */
export function brickMaterials(colour: string): BrickMaterials {
  if (brickCache?.colour === colour) return brickCache.set;
  stoneMaterials();
  for (const m of brickCache ? [brickCache.set.wall, ...brickCache.set.ring] : []) {
    if (m === brickCache?.set.wall) {
      m.map?.dispose();
      m.normalMap?.dispose();
    }
    m.dispose();
  }
  const set: BrickMaterials = {
    wall: make('#ffffff', brickwork(colour), normals(brickwork(colour, true))),
    ring: [make(colour, plain), make(shade(colour, 0.93), plain), make(shade(colour, 0.68), plain)],
  };
  brickCache = { colour, set };
  return set;
}
