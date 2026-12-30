import type { Config } from '../core/config';
import { softAt } from './brushwork';

/**
 * The layers of soft noise whose sum is the ripples. Each is turned from the others, of a size
 * unrelated to theirs, and wanders its own way, so no direction or repeat shows: `size` is as a
 * share of the ripple size, `turn` and `heading` are in radians.
 */
const LAYERS = [
  { size: 1, turn: 0.35, heading: 0.4, weight: 0.45 },
  { size: 1.37, turn: 1.9, heading: 2.5, weight: 0.35 },
  { size: 2.23, turn: 4.1, heading: 4.6, weight: 0.2 },
] as const;
/** Patches across one tile of the soft noise. */
const PER_TILE = 4;
/** What the layers' sum is scaled by, to reach from about -1 to 1. */
const GAIN = 4;

/**
 * Soft, broad ripples of light and dark wandering over all the water. They are placed by the
 * position on the map, so every stretch of water shares them. It is only a look: nothing moves but
 * the light, and nothing in the game reads it.
 */
export class WaterRipple {
  readonly uniforms = {
    uRipple: { value: 0 },
    /** The width of one patch of the finest layer, in units. */
    uRippleSize: { value: 1 },
    /** How far the layers have wandered, in units. */
    uRippleTravel: { value: 0 },
  };

  /** Wander on for `dt` seconds, at the settings as they are now. */
  update(dt: number, look: Config['look']): void {
    const u = this.uniforms;
    u.uRipple.value = look.waterRipple;
    u.uRippleSize.value = Math.max(0.1, look.waterRippleSize);
    u.uRippleTravel.value += look.waterRippleSpeed * dt;
  }

  /** How much lighter (up to 1) or darker (down to -1) a point is: the shader's sum. */
  at(x: number, z: number): number {
    const { uRipple, uRippleSize, uRippleTravel } = this.uniforms;
    if (uRipple.value === 0) return 0;
    let sum = 0;
    for (const l of LAYERS) {
      const c = Math.cos(l.turn);
      const s = Math.sin(l.turn);
      const px = x - Math.cos(l.heading) * uRippleTravel.value;
      const pz = z - Math.sin(l.heading) * uRippleTravel.value;
      const tile = uRippleSize.value * l.size * PER_TILE;
      sum += (softAt((px * c - pz * s) / tile, (px * s + pz * c) / tile) - 0.5) * l.weight;
    }
    return uRipple.value * Math.max(-1, Math.min(1, sum * GAIN));
  }
}

/** The one pattern, over all the water. */
export const waterRipple = new WaterRipple();

const f = (n: number): string => n.toFixed(4);

const layer = (l: (typeof LAYERS)[number]): string => {
  const c = Math.cos(l.turn);
  const s = Math.sin(l.turn);
  return `
  p = xz - vec2(${f(Math.cos(l.heading))}, ${f(Math.sin(l.heading))}) * uRippleTravel;
  sum += (softNoise(vec2(p.x * ${f(c)} - p.y * ${f(s)}, p.x * ${f(s)} + p.y * ${f(c)})
    / (uRippleSize * ${f(l.size * PER_TILE)})) - 0.5) * ${f(l.weight)};`;
};

/** `rippleAt(xz)`: how much lighter or darker the water is there. Needs `BRUSH_GLSL`. */
export const RIPPLE_GLSL = /* glsl */ `
uniform float uRipple;
uniform float uRippleSize;
uniform float uRippleTravel;
float rippleAt(vec2 xz) {
  float sum = 0.0;
  vec2 p;${LAYERS.map(layer).join('')}
  return uRipple * clamp(sum * ${f(GAIN)}, -1.0, 1.0);
}
`;
