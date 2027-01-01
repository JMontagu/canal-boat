import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LOCK_BOW } from '../src/core/boat';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { GATE_FACE, Opening, openingBeats, type OpeningStage } from '../src/core/opening';
import { waterHalf } from '../src/core/waterArea';
import { BoatView } from '../src/view/boatView';
import { BoatWaterView } from '../src/view/boatWaterView';
import { frame, makeGame } from './helpers';

const STEP = 1 / 60;
const LAPTOP: OpeningStage = { entry: -3, narrow: false };
const PHONE: OpeningStage = { entry: -1, narrow: true };

/** An opening, and every frame of it played out. */
function play(stage = LAPTOP, tweak: (c: (typeof DEFAULT_CONFIG)['opening']) => void = () => {}) {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  tweak(cfg.opening);
  const thuds: number[] = [];
  const opening = new Opening(cfg, () => stage, { onBump: () => thuds.push(opening.time) });
  const frames = [];
  for (let i = 0; i < 60 * 40 && !opening.done; i++) {
    frames.push({ t: opening.time, ...opening.boat, ...opening.sound, ring: opening.ring });
    opening.update(STEP);
  }
  return { opening, frames, thuds, beats: openingBeats(cfg.opening, stage.narrow) };
}

describe('opening AC-3: the boat comes in', () => {
  for (const [name, stage] of [
    ['laptop', LAPTOP],
    ['phone', PHONE],
  ] as const) {
    it(`slows gently to touch the gates once, drifts back and rests where it waits (${name})`, () => {
      const { frames, beats } = play(stage);
      const before = frames.filter((f) => f.t <= beats.touch);
      const after = frames.filter((f) => f.t > beats.touch);
      // Out of the picture until it is time to come in.
      for (const f of before.filter((f) => f.t < beats.enter - 1e-6))
        expect(f.bow).toBeLessThan(stage.entry);
      const speeds = before.slice(1).map((f, i) => (f.bow - before[i]!.bow) / STEP);
      for (let i = 1; i < speeds.length; i++) {
        expect(speeds[i]!).toBeGreaterThan(0);
        expect(speeds[i]!).toBeLessThanOrEqual(speeds[i - 1]! + 1e-6);
      }
      expect(speeds[speeds.length - 1]!).toBeLessThan(0.7);
      expect(Math.max(...frames.map((f) => f.bow))).toBeLessThanOrEqual(GATE_FACE + 1e-9);
      expect(before[before.length - 1]!.bow).toBeCloseTo(GATE_FACE, 1);
      expect(Math.min(...after.map((f) => f.bow))).toBeCloseTo(GATE_FACE - 0.8, 2);
      // It touches once: coming back it stops short, at its waiting place.
      const turn = after.findIndex((f) => f.bow < GATE_FACE - 0.79);
      expect(Math.max(...after.slice(turn).map((f) => f.bow))).toBeLessThanOrEqual(LOCK_BOW + 1e-9);
      expect(frames[frames.length - 1]!.bow).toBe(LOCK_BOW);
      // No part of the drift is faster than the boat came in.
      const drift = after.slice(1).map((f, i) => Math.abs(f.bow - after[i]!.bow) / STEP);
      expect(Math.max(...drift)).toBeLessThan(speeds[0]!);
    });
  }

  it('comes to rest with no drift back set', () => {
    const { frames } = play(LAPTOP, (o) => (o.recoil = 0));
    expect(Math.min(...frames.slice(-200).map((f) => f.bow))).toBeGreaterThan(LOCK_BOW - 0.02);
    expect(frames[frames.length - 1]!.bow).toBe(LOCK_BOW);
  });
});

describe('opening AC-16: the bump', () => {
  it('thuds once, as the bow touches', () => {
    const { thuds, beats } = play();
    expect(thuds).toHaveLength(1);
    expect(Math.abs(thuds[0]! - beats.touch)).toBeLessThan(STEP + 1e-6);
  });

  it('rocks the boat, dying away to nothing without a jump', () => {
    const { frames, beats } = play();
    expect(frames.filter((f) => f.t <= beats.touch).every((f) => f.rock === 0)).toBe(true);
    const rock = frames.map((f) => f.rock);
    const peak = Math.max(...rock.map(Math.abs));
    expect(peak).toBeGreaterThan(DEFAULT_CONFIG.opening.settle * 0.5);
    expect(peak).toBeLessThanOrEqual(DEFAULT_CONFIG.opening.settle);
    for (let i = 1; i < rock.length; i++)
      expect(Math.abs(rock[i]! - rock[i - 1]!)).toBeLessThan(0.006);
    expect(rock.slice(-30).every((r) => r === 0)).toBe(true);
    // From side to side, slowly.
    const turns = rock.filter((r, i) => i > 0 && r * rock[i - 1]! < 0).length;
    expect(turns).toBeGreaterThanOrEqual(2);
    expect(turns).toBeLessThanOrEqual(6);
  });
});

describe('opening AC-18: how long it lasts', () => {
  it('takes about 11 seconds on a laptop and no more than 13 on an upright phone', () => {
    const laptop = play(LAPTOP);
    expect(laptop.opening.time).toBeGreaterThan(10.5);
    expect(laptop.opening.time).toBeLessThan(11.5);
    expect(play(PHONE).beats.lit).toBeLessThanOrEqual(13 + 1e-9);
  });

  it('waits for the boat as well as the camera before the glint', () => {
    const cfg = cloneConfig(DEFAULT_CONFIG).opening;
    cfg.floatUp = cfg.floatBack = 0.5;
    const beats = openingBeats(cfg, false);
    expect(beats.glint).toBeCloseTo(beats.rest + cfg.glintDelay);
  });
});

describe('opening AC-21: the sound comes in layers', () => {
  it('has water from the start, creaks from creakDelay, and wind only after the thud', () => {
    const { frames, beats } = play();
    for (const f of frames) {
      expect(f.water, `water at ${f.t}`).toBe(f.t < beats.land);
      if (f.t < 0.8 - 1e-6) expect(f.creaking).toBe(false);
      if (f.t < beats.touch) expect(f.wind).toBe(false);
      if (f.t >= beats.mid) expect(f.wind).toBe(true);
    }
    const first = frames.find((f) => f.creaking)!;
    expect(first.t).toBeCloseTo(0.8, 1);
    expect(first.t).toBeLessThan(beats.enter);
    expect(first.bow).toBeLessThan(LAPTOP.entry);
  });
});

describe('opening: the ring and the clock', () => {
  it('shows the ring only from when the glint lands', () => {
    const { frames, beats } = play();
    for (const f of frames) expect(f.ring).toBe(f.t >= beats.land);
  });

  it('waits at the first moment until it is started', () => {
    const opening = new Opening(cloneConfig(DEFAULT_CONFIG), () => LAPTOP);
    expect(opening.time).toBe(0);
    expect(opening.boat.bow).toBeLessThan(LAPTOP.entry);
    expect(opening.ring).toBe(false);
    expect(opening.done).toBe(false);
  });
});

describe('opening: the boat as it is drawn', () => {
  /** The corners of the boat as drawn, across and along the lock's line. */
  const corners = (
    view: BoatView,
    lock: { pos: { x: number; z: number }; dir: { x: number; z: number } },
  ) => {
    const out: Array<{ s: number; d: number }> = [];
    const p = new THREE.Vector3();
    view.group.updateMatrixWorld(true);
    view.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const at = o.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
        const [x, z] = [p.x - lock.pos.x, p.z - lock.pos.z];
        out.push({ s: x * lock.dir.x + z * lock.dir.z, d: z * lock.dir.x - x * lock.dir.z });
      }
    });
    return out;
  };

  it('AC-3, AC-16: keeps to the middle, off the gates and the walls, rocking as it does', () => {
    const { game, cfg, map } = makeGame();
    const opening = new Opening(cfg, () => LAPTOP);
    const view = new BoatView(game, cfg, () => opening.boat);
    const wall = waterHalf(cfg.canal, cfg.canal.depth, true);
    view.update(frame({ cfg }));
    expect(Math.max(...corners(view, map.lock).map((c) => c.s))).toBeLessThan(LAPTOP.entry);
    for (; !opening.done; opening.update(0.1)) {
      view.update(frame({ cfg, time: opening.time }));
      const at = corners(view, map.lock);
      // The planks of the gates are 0.04 behind their top rail.
      expect(Math.max(...at.map((c) => c.s))).toBeLessThan(GATE_FACE + 0.02);
      expect(Math.max(...at.map((c) => Math.abs(c.d)))).toBeLessThan(wall - 0.2);
      expect(Math.max(...at.map((c) => c.d)) + Math.min(...at.map((c) => c.d))).toBeLessThan(0.3);
    }
  });

  it('AC-4, AC-13: ends just where the waiting boat is drawn', () => {
    const { game, cfg } = makeGame();
    const opening = new Opening(cfg, () => LAPTOP);
    while (!opening.done) opening.update(STEP);
    const staged = new BoatView(game, cfg, () => opening.boat);
    const waiting = new BoatView(game, cfg);
    for (const v of [staged, waiting]) {
      v.update(frame({ cfg, time: 3 }));
      v.group.updateMatrixWorld(true);
    }
    expect(staged.group.matrixWorld.elements).toEqual(waiting.group.matrixWorld.elements);
    expect(staged.group.children[0]!.matrixWorld.elements).toEqual(
      waiting.group.children[0]!.matrixWorld.elements,
    );
  });

  it('AC-3: leaves its wake as it comes in, which dies away once it has stopped', () => {
    const { game, cfg } = makeGame();
    const opening = new Opening(cfg, () => LAPTOP);
    const view = new BoatWaterView(game, () => opening.boat);
    const wakes: number[] = [];
    for (; !opening.done; opening.update(0.1)) {
      view.update(frame({ cfg, dt: 0.1, time: opening.time }));
      wakes.push(view.wake);
    }
    expect(wakes[25]).toBe(1);
    expect(wakes[wakes.length - 1]).toBe(0);
    expect(game.lockRun.trail.strength).toBe(0);
  });
});
