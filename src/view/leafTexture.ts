import * as THREE from 'three';
import { mulberry32 } from '../core/noise';

const SIZE = 128;
/** A solid corner of the texture, for the parts of a tree with no ragged edge. */
export const SOLID_UV: readonly [number, number] = [0.02, 0.02];

/** A clump of leaf dabs with a ragged, cut-out edge: round dabs, or long hanging ones. */
function leafTexture(hanging: boolean): THREE.DataTexture {
  const rand = mulberry32(hanging ? 23 : 11);
  const px = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) px.set([120, 128, 128, 0], i * 4);
  for (let k = 0; k < (hanging ? 150 : 120); k++) {
    const around = rand() * Math.PI * 2;
    const out = Math.sqrt(rand()) * (hanging ? 0.36 : 0.4) * SIZE;
    const cx = SIZE / 2 + Math.cos(around) * out * (hanging ? 0.8 : 1);
    const cy = SIZE / 2 + Math.sin(around) * out;
    const length = hanging ? 12 + rand() * 9 : 6 + rand() * 6;
    const width = hanging ? 1.9 + rand() * 1.2 : 3 + rand() * 2.6;
    const angle = hanging ? Math.PI / 2 + (rand() - 0.5) * 0.5 : rand() * Math.PI;
    const tone = 60 + rand() * 195;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const r = Math.ceil(length);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        const u = (x * ca + y * sa) / length;
        const v = (-x * sa + y * ca) / width;
        if (u * u + v * v > 1) continue;
        const ix = Math.floor(cx + x);
        const iy = Math.floor(cy + y);
        if (ix < 1 || iy < 1 || ix >= SIZE - 1 || iy >= SIZE - 1) continue;
        px.set([tone, 128, 128, 255], (iy * SIZE + ix) * 4);
      }
    }
  }
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 6; x++) px.set([128, 128, 128, 255], (y * SIZE + x) * 4);
  const t = new THREE.DataTexture(px, SIZE, SIZE);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let cache: { round: THREE.DataTexture; hanging: THREE.DataTexture } | null = null;

/** The two leaf textures, painted once and shared by every tree. */
export function leafTextures(): { round: THREE.DataTexture; hanging: THREE.DataTexture } {
  cache ??= { round: leafTexture(false), hanging: leafTexture(true) };
  return cache;
}
