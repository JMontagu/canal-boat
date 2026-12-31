import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap, type Pt } from '../src/core/heightmap';
import { SealImprint } from '../src/view/sealImprint';
import { WaxSeal, type SealLook } from '../src/view/waxSeal';
import { frame, makeGame } from './helpers';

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
    const heights = new Float32Array(65 * 65).fill(3);
    const land = new Heightmap(65, 0.5, heights);
    let stamped: Pt | null = at;
    const print = new SealImprint(land, () => stamped);
    const run = (): void => {
      for (let t = 0; t < 1; t += 0.05) print.update(frame({ dt: 0.05 }));
    };
    return { print, surface: land.surface, run, gone: () => (stamped = null) };
  };

  it('survey AC-36: stays while the ground under it is whole, and goes once it is cut', () => {
    const { print, surface, run } = make();
    run();
    expect(print.mesh.visible).toBe(true);
    surface.fill(2);
    run();
    expect(print.mesh.visible).toBe(false);
    // Filled in again, it does not come back.
    surface.fill(3);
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

  it('survey AC-36: never shows over ground the crew has cut, on a dug line', () => {
    const { game } = makeGame(7);
    const end = game.site.path.end as Pt;
    const h = game.site.map.lock.dir;
    game.beginSurvey(end);
    expect(game.placeSurveyAt({ x: end.x + h.x * 14, z: end.z + h.z * 14 })).toBe(true);
    const seal = game.sealPoint as Pt;
    const { hm } = game.site;
    const before = hm.surfaceAt(seal.x, seal.z);
    const print = new SealImprint(hm, () => (game.phase === 'idle' ? null : seal));
    print.update(frame({ dt: 0 }));
    game.approveSurvey();
    let shown = 0;
    for (let t = 0; t < 120 && game.phase !== 'idle'; t += 0.05) {
      game.update(0.05);
      print.update(frame({ dt: 0.2 }));
      if (!print.mesh.visible) continue;
      shown++;
      const box = print.mesh.geometry.getAttribute('position');
      for (let i = 0; i < box.count; i++)
        expect(box.getY(i) - hm.surfaceAt(box.getX(i), box.getZ(i))).toBeLessThan(0.2);
    }
    expect(shown).toBeGreaterThan(0);
    expect(print.mesh.visible).toBe(false);
    expect(hm.surfaceAt(seal.x, seal.z)).toBeLessThan(before);
  });
});
