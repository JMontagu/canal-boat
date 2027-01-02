import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap } from '../src/core/heightmap';
import { CanalEndRing, type CanalEndLook } from '../src/view/canalEnd';
import type { Frame } from '../src/view/view';

const cfg = cloneConfig(DEFAULT_CONFIG);
const LEVEL = 3;

function make() {
  const hm = new Heightmap(65, 0.5, new Float32Array(65 * 65).fill(LEVEL));
  const look: CanalEndLook = {
    at: { x: 0, z: 0 },
    heading: { x: 0, z: -1 },
    shown: true,
    held: false,
    surveying: false,
    hot: false,
    revision: 0,
  };
  const ring = new CanalEndRing(hm, LEVEL, () => look);
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60)
      ring.update({ dt: 1 / 60, time: t, gameTime: t, cfg, contourAlpha: 0 } as Frame);
  };
  return { ring, look, run };
}

describe('the canal end’s ring', () => {
  it('survey AC-31: a held press only takes it part of the way down', () => {
    const { ring, look, run } = make();
    run(1);
    expect(ring.down).toBe(0);
    look.held = true;
    run(5);
    expect(ring.down).toBe(0.5);
    look.held = false;
    run(1);
    expect(ring.down).toBe(0);
  });

  it('opening AC-8: fades in as slowly as it is asked to, and at its usual pace after', () => {
    const { ring, look, run } = make();
    look.fadeIn = 1;
    run(0.5);
    expect(ring.lit).toBeCloseTo(0.5, 1);
    run(0.6);
    expect(ring.lit).toBe(1);
    look.fadeIn = undefined;
    look.shown = false;
    run(cfg.survey.ringTurn + 0.05);
    expect(ring.lit).toBe(0);
  });

  it('survey AC-10: its size follows the marker size', () => {
    const width = (markerSize: number): number => {
      cfg.survey.markerSize = markerSize;
      const { ring, run } = make();
      run(1);
      const box = new Box3().setFromObject(ring.group);
      cfg.survey.markerSize = DEFAULT_CONFIG.survey.markerSize;
      return box.max.x - box.min.x;
    };
    expect(width(2.5) / width(1)).toBeCloseTo(2.5, 1);
  });

  it('survey AC-22: goes down for a survey and floats again when it is cancelled', () => {
    const { ring, look, run } = make();
    look.surveying = true;
    run(1);
    expect(ring.down).toBe(1);
    look.surveying = false;
    run(1);
    expect(ring.down).toBe(0);
  });

  it('survey AC-21: fades out when it cannot be used, and back in when it can', () => {
    const { ring, look, run } = make();
    run(1);
    expect(ring.group.visible).toBe(true);
    look.shown = false;
    run(1);
    expect(ring.group.visible).toBe(false);
    look.shown = true;
    run(1);
    expect(ring.amount).toBe(1);
  });
});
