import { mulberry32 } from './noise';

/** A tree. Its seed decides its size and colour, so a tree looks the same wherever it is drawn. */
export interface TreeSpec {
  x: number;
  z: number;
  seed: number;
}

/** One wildflower. Flowers grow in patches. */
export interface Flower {
  x: number;
  z: number;
  seed: number;
  /** Index into FLOWER_COLORS. */
  color: number;
  patch: number;
}

export const FLOWER_COLORS = ['#d86a9a', '#f2d04a', '#ece6ff', '#8a6ad8', '#6aa4e8', '#e8844a'];

export interface TreeParams {
  dark: boolean;
  crown: number;
  spin: number;
  top: number;
  topDx: number;
  topDz: number;
  scale: number;
}

/** The size and colour of a tree from its seed. */
export function treeParams(seed: number): TreeParams {
  const rand = mulberry32(seed);
  const dark = rand() < 0.4;
  const crown = 1.2 + rand() * 0.4;
  const spin = rand() * 3;
  const top = 0.8 + rand() * 0.3;
  const topDx = (rand() - 0.5) * 0.5;
  const topDz = (rand() - 0.5) * 0.5;
  const scale = 0.9 + rand() * 0.5;
  return { dark, crown, spin, top, topDx, topDz, scale };
}

/** A wildflower's look from its seed, so it is the same wherever it is drawn. */
export interface FlowerParams {
  /** Its height, as a multiple of a size-1 flower's. */
  size: number;
  /** Its bloom's radius at size 1. */
  bloomR: number;
  /** The way it faces, and so droops when it wilts, in radians. */
  angle: number;
  /** Small shifts of its bloom's hue and lightness. */
  hue: number;
  light: number;
}

/** The size, bloom and colour shift of a flower from its seed. */
export function flowerParams(seed: number): FlowerParams {
  const rand = mulberry32(seed);
  const size = 0.8 + rand() * 0.5;
  const bloomR = 0.07 + rand() * 0.05;
  const angle = rand() * Math.PI * 2;
  const hue = (rand() - 0.5) * 0.03;
  const light = (rand() - 0.5) * 0.06;
  return { size, bloomR, angle, hue, light };
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export type TreeStage = 'standing' | 'chopping' | 'falling' | 'resting' | 'fading' | 'gone';

/**
 * A tree's chopping, given the seconds since it began and the total time. It shakes under three
 * blows, falls over, lies a moment, then fades away.
 */
export function treeStage(
  elapsed: number,
  total: number,
): { stage: TreeStage; shake: number; fall: number; fade: number } {
  if (elapsed < 0) return { stage: 'standing', shake: 0, fall: 0, fade: 0 };
  if (elapsed >= total) return { stage: 'gone', shake: 0, fall: 1, fade: 1 };
  const f = elapsed / total;
  if (f < 0.3) {
    const u = f / 0.3;
    return {
      stage: 'chopping',
      shake: Math.abs(Math.sin(u * Math.PI * 3)) * (0.4 + 0.6 * u),
      fall: 0,
      fade: 0,
    };
  }
  if (f < 0.62) {
    const u = clamp01((f - 0.3) / 0.32);
    return { stage: 'falling', shake: 0, fall: u * u, fade: 0 };
  }
  if (f < 0.78) return { stage: 'resting', shake: 0, fall: 1, fade: 0 };
  return { stage: 'fading', shake: 0, fall: 1, fade: clamp01((f - 0.78) / 0.22) };
}

export type FlowerStageName = 'standing' | 'wilting' | 'gone';

/** A flower's wilting: it droops, browns and then shrinks away. Each runs from 0 to 1. */
export function flowerStage(
  elapsed: number,
  total: number,
): { stage: FlowerStageName; wilt: number; brown: number; shrink: number } {
  if (elapsed < 0) return { stage: 'standing', wilt: 0, brown: 0, shrink: 0 };
  if (elapsed >= total) return { stage: 'gone', wilt: 1, brown: 1, shrink: 1 };
  const f = elapsed / total;
  return {
    stage: 'wilting',
    wilt: clamp01(f / 0.45),
    brown: clamp01((f - 0.15) / 0.55),
    shrink: clamp01((f - 0.7) / 0.3),
  };
}

/** A small delay, up to `max` seconds, that differs from one item to the next. */
export function clearDelay(seed: number, max: number): number {
  return ((seed * 0.6180339887) % 1) * max;
}
