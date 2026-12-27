import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import { brushPixels, DAB } from '../src/view/brushwork';
import { INK } from '../src/view/surveyGuide';

const SIZE = 512;
/** Before the Picturesque refresh: the grass, and the darkest its old speckle made it. */
const OLD = { low: '#6f9f55', high: '#c2b46c', darkest: 0.9 };
/** The contour ink, as the terrain shader draws it, and the survey's. */
const INKS = { contour: new THREE.Color(0.0467, 0.0423, 0.0331), survey: INK.valid };

const luminance = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/**
 * The WCAG contrast of an ink on a colour in this share of the light. The contour ink is part of
 * the ground and dims with it; the survey's is not lit.
 */
const contrast = (ink: keyof typeof INKS, c: THREE.Color, light: number): number =>
  (luminance(c) * light + 0.05) / (luminance(INKS[ink]) * (ink === 'contour' ? light : 1) + 0.05);

/** CIE Lab, where distance is about how different two colours look. */
function lab(hex: string): number[] {
  const { r, g, b } = new THREE.Color(hex);
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** The grass under every pair of dabs the shader can lay on it, at strength 1. */
function dabbed(hex: string): THREE.Color[] {
  const px = brushPixels();
  const base = new THREE.Color(hex);
  return Array.from({ length: 4000 }, (_, k) => {
    const i = ((k * 7919) % (SIZE * SIZE)) * 4;
    const j = ((k * 104729 + 31) % (SIZE * SIZE)) * 4;
    const at = (n: number): number => (px[n] as number) / 255 - 0.5;
    const tone = Math.max(at(i) * DAB.tone.fine + at(j) * DAB.tone.broad, DAB.darkest);
    const warmth = at(i + 1) * DAB.warmth.fine + at(j + 1) * DAB.warmth.broad;
    const [r, g, b] = DAB.warm.map((w) => (1 + tone) * (1 + warmth * w)) as [
      number,
      number,
      number,
    ];
    return new THREE.Color(base.r * r, base.g * g, base.b * b);
  });
}

describe('brushwork', () => {
  it('averages out to the plain colour, so far ground neither shifts nor flickers', () => {
    const px = brushPixels();
    for (const channel of [0, 1, 2]) {
      let sum = 0;
      for (let i = channel; i < px.length; i += 4) sum += px[i] as number;
      expect(sum / (px.length / 4) / 255).toBeCloseTo(0.5, 1);
    }
  });

  it.each([
    ['contour', 'low', DEFAULT_CONFIG.look.grassLow, OLD.low],
    ['contour', 'high', DEFAULT_CONFIG.look.grassHigh, OLD.high],
    ['survey', 'low', DEFAULT_CONFIG.look.grassLow, OLD.low],
    ['survey', 'high', DEFAULT_CONFIG.look.grassHigh, OLD.high],
  ] as const)(
    'look-and-feel AC-13: %s ink stands out from the %s grass as well as before',
    (ink, _name, now, old) => {
      const shades = dabbed(now);
      for (const light of [1, 1 - DEFAULT_CONFIG.look.cloudShade]) {
        const before = new THREE.Color(old);
        const mean = shades.reduce((s, c) => s + contrast(ink, c, light), 0) / shades.length;
        expect(mean).toBeGreaterThanOrEqual(contrast(ink, before, light));
        const worst = Math.min(...shades.map((c) => contrast(ink, c, light)));
        expect(worst).toBeGreaterThanOrEqual(
          contrast(ink, before.multiplyScalar(OLD.darkest), light),
        );
      }
    },
  );

  it('keeps low grass, high grass, path and soil easy to tell apart', () => {
    const { grassLow, grassHigh, pathColor, soil, waterColor } = DEFAULT_CONFIG.look;
    const apart = (a: string, b: string): number => {
      const [p, q] = [lab(a), lab(b)] as [number[], number[]];
      return Math.hypot(...p.map((v, i) => v - (q[i] as number)));
    };
    for (const ground of [grassLow, grassHigh, soil])
      expect(apart(pathColor, ground)).toBeGreaterThan(20);
    for (const grass of [grassLow, grassHigh]) {
      expect(apart(soil, grass)).toBeGreaterThan(20);
      expect(apart(waterColor, grass)).toBeGreaterThan(20);
    }
  });
});
