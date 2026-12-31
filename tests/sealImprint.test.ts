import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { SealImprint } from '../src/view/sealImprint';
import { WaxSeal, type SealLook } from '../src/view/waxSeal';
import { frame } from './helpers';

const hm = new Heightmap(65, 0.5, new Float32Array(65 * 65).fill(3));

describe('the wax under a press', () => {
  const look: SealLook = { at: { x: 0, z: 0 }, y: 3, state: 'blank' };
  const make = () => {
    const seal = new WaxSeal(() => look);
    const run = (state: SealLook['state'], seconds: number): void => {
      look.state = state;
      for (let t = 0; t < seconds; t += 0.02) seal.update(frame({ dt: 0.02 }));
    };
    return { seal, run };
  };

  it('survey AC-35: held, it shows the stamp; let off, it is plain wax again', () => {
    const { seal, run } = make();
    run('blank', 0.5);
    expect(seal.bite).toBe(0);
    run('held', 0.5);
    expect(seal.bite).toBe(1);
    run('blank', 0.5);
    expect(seal.bite).toBe(0);
  });

  it('survey AC-35: released on, it keeps the stamp and goes', () => {
    const { seal, run } = make();
    run('held', 0.5);
    run('approved', 0.5);
    expect(seal.bite).toBe(1);
    run('approved', cloneConfig(DEFAULT_CONFIG).survey.sealFade);
    expect(seal.group.visible).toBe(false);
  });
});

describe('the print left in the dirt', () => {
  const at: Pt = { x: 4, z: 0 };
  const make = () => {
    const samples: Pt[] = [{ x: -4, z: 0 }];
    let stamped: Pt | null = at;
    const print = new SealImprint({ hm, path: { samples } }, () => stamped);
    const run = (): void => {
      for (let t = 0; t < 1; t += 0.05) print.update(frame({ dt: 0.05 }));
    };
    return { print, samples, run, gone: () => (stamped = null) };
  };

  it('survey AC-36: stays until the digging reaches it', () => {
    const { print, samples, run } = make();
    run();
    expect(print.mesh.visible).toBe(true);
    samples.push({ x: 0, z: 0 });
    run();
    expect(print.mesh.visible).toBe(true);
    samples.push({ ...at });
    run();
    expect(print.mesh.visible).toBe(false);
  });

  it('survey AC-36: goes if the line is no more', () => {
    const { print, run, gone } = make();
    run();
    gone();
    run();
    expect(print.mesh.visible).toBe(false);
  });
});
