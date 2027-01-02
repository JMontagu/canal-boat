import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LOCK_BOW } from '../src/core/boat';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { GATE_FACE, Opening, openingBeats, type OpeningStage } from '../src/core/opening';
import { waterHalf } from '../src/core/waterArea';
import { BoatView } from '../src/view/boatView';
import { BoatWaterView } from '../src/view/boatWaterView';
import { GlintFlight } from '../src/view/glintFlight';
import { WAX_GOES } from '../src/ui/startMenu';
import { frame, makeGame } from './helpers';

const STEP = 1 / 60;
const LAPTOP: OpeningStage = { entry: -3 };
const PHONE: OpeningStage = { entry: -1 };

/** An opening, and every frame of it played out. */
function play(stage = LAPTOP, tweak: (c: (typeof DEFAULT_CONFIG)['opening']) => void = () => {}) {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  tweak(cfg.opening);
  const thuds: number[] = [];
  const opening = new Opening(cfg, () => stage, { onBump: () => thuds.push(opening.time) });
  const frames = [];
  for (let i = 0; i < 60 * 40 && !opening.done; i++) {
    frames.push({ t: opening.time, ...opening.boat, ring: opening.ring });
    opening.update(STEP);
  }
  return { opening, frames, thuds, beats: openingBeats(cfg.opening) };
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
  it('takes about 12 and a quarter seconds, the same on a laptop and an upright phone', () => {
    const laptop = play(LAPTOP).opening.time;
    // From the press: the clock starts once the menu's wax has gone into the page.
    expect(WAX_GOES + laptop).toBeGreaterThan(11.75);
    expect(WAX_GOES + laptop).toBeLessThan(12.75);
    expect(play(PHONE).opening.time).toBe(laptop);
  });

  it('waits for the boat as well as the camera before the glint', () => {
    const cfg = cloneConfig(DEFAULT_CONFIG).opening;
    cfg.rise = 1;
    const beats = openingBeats(cfg);
    expect(beats.glint).toBeCloseTo(beats.rest + cfg.glintDelay);
  });
});

describe('opening AC-9: skipping', () => {
  /** An opening skipped at `at`, and every frame of it from then on. */
  const skip = (at: number) => {
    const thuds: number[] = [];
    const opening = new Opening(cloneConfig(DEFAULT_CONFIG), () => LAPTOP, {
      onBump: () => thuds.push(opening.time),
    });
    while (opening.time < at) opening.update(STEP);
    const from = opening.time;
    const before = opening.boat;
    opening.skip();
    const frames = [{ t: opening.time, ...opening.boat, ring: opening.ring }];
    while (!opening.done) {
      opening.update(STEP);
      frames.push({ t: opening.time, ...opening.boat, ring: opening.ring });
    }
    return { opening, frames, thuds, before, from, took: opening.time - from };
  };
  const { touch, land, lit } = openingBeats(DEFAULT_CONFIG.opening);
  const TIMES = Array.from({ length: 48 }, (_, i) => i * 0.25);

  it('ends it within about a second, whenever it comes', () => {
    for (const at of TIMES) {
      const { took } = skip(at);
      expect(took).toBeLessThan(1.1);
      if (at < land) expect(took).toBeGreaterThan(0.9);
    }
  });

  it('eases the boat to its place with no jump, and never into the gates', () => {
    for (const at of TIMES) {
      const { frames, before } = skip(at);
      expect(frames[0]!.bow).toBe(before.bow);
      expect(frames[0]!.rock).toBe(before.rock);
      const end = frames[frames.length - 1]!;
      expect(end.bow).toBeCloseTo(LOCK_BOW, 9);
      expect(end.rock).toBeCloseTo(0, 9);
      expect(Math.max(...frames.map((f) => f.bow))).toBeLessThanOrEqual(GATE_FACE);
      const speeds = frames.slice(1).map((f, i) => (f.bow - frames[i]!.bow) / STEP);
      for (let i = 1; i < speeds.length; i++)
        expect(Math.abs(speeds[i]! - speeds[i - 1]!)).toBeLessThan(2.5);
    }
  });

  it('AC-16: makes no thud if it comes before the bump, and no second one after it', () => {
    for (const at of TIMES) {
      const { thuds, from } = skip(at);
      expect(thuds).toHaveLength(from >= touch ? 1 : 0);
    }
  });

  it('shows the ring at once', () => {
    for (const at of TIMES) expect(skip(at).frames.every((f) => f.ring)).toBe(true);
  });

  it('comes once: another press does not start it over', () => {
    const opening = new Opening(cloneConfig(DEFAULT_CONFIG), () => LAPTOP);
    opening.skip();
    for (let t = 0; t < 1.05; t += STEP) {
      opening.update(STEP);
      if (!opening.done) opening.skip();
    }
    expect(opening.done).toBe(true);
    expect(opening.time).toBeLessThan(lit);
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

describe('opening AC-8, AC-17: the glint and its ink', () => {
  const { game, cfg } = makeGame();
  /** Play it, skipped at `skipAt`, and note at each frame what of them is drawn. */
  const watch = (skipAt = Infinity) => {
    const opening = new Opening(cfg, () => LAPTOP);
    const flight = new GlintFlight(game.site, cfg, () => opening.glint);
    const [spark, ink] = flight.group.children as [THREE.Mesh, THREE.Mesh];
    const undoable = game.history.canUndo;
    const frames = [];
    for (let i = 0; i < 60 * 40; i++) {
      if (opening.time >= skipAt) opening.skip();
      flight.update(frame({ cfg }));
      frames.push({
        t: opening.time,
        glint: opening.glint,
        spark: spark.visible,
        ink: ink.visible,
        strength: (ink.material as THREE.Material).opacity,
        ring: opening.ring,
      });
      if (opening.done) break;
      opening.update(STEP);
    }
    expect(game.phase).toBe('idle');
    expect(game.history.canUndo).toBe(undoable);
    return { frames, beats: opening.beats };
  };

  it('AC-8: it leaves glintDelay after all is still, lands as the ring starts, and goes into it', () => {
    const { frames, beats } = watch();
    expect(beats.glint).toBeCloseTo(Math.max(beats.up, beats.rest) + cfg.opening.glintDelay);
    const seen = frames.filter((f) => f.spark);
    expect(seen[0]!.t).toBeGreaterThanOrEqual(beats.glint);
    expect(seen[0]!.t).toBeLessThan(beats.glint + 2 * STEP);
    for (const f of seen) expect(f.glint!.flown < 1).toBe(!f.ring);
    expect(seen[seen.length - 1]!.t).toBeGreaterThan(beats.land);
    expect(seen[seen.length - 1]!.t).toBeLessThan(beats.lit);
  });

  it('AC-17: the ink shows from late in the flight, fades with the ring, and is gone once it is lit', () => {
    const { frames, beats } = watch();
    const inked = frames.filter((f) => f.ink);
    expect(inked[0]!.t).toBeGreaterThan((beats.glint + beats.land) / 2);
    expect(inked[0]!.t).toBeLessThan(beats.land);
    const fading = inked.filter((f) => f.t > beats.land).map((f) => f.strength);
    expect(fading.length).toBeGreaterThan(10);
    for (let i = 1; i < fading.length; i++) expect(fading[i]).toBeLessThan(fading[i - 1]!);
    expect(fading[fading.length - 1]).toBeLessThan(0.05);
    expect(frames[frames.length - 1]).toMatchObject({ glint: null, spark: false, ink: false });
  });

  it('AC-9, AC-17: neither shows from a skip on, whenever it comes', () => {
    for (let at = 0; at < 12; at += 0.5) {
      const from = watch(at).frames.filter((f) => f.t >= at);
      expect(from.length).toBeGreaterThan(0);
      expect(from.some((f) => f.spark || f.ink)).toBe(false);
    }
  });

  it('leaves nothing out of place with no time set for the flight or the ring', () => {
    const c = cloneConfig(DEFAULT_CONFIG);
    Object.assign(c.opening, { glintTime: 0, ringFade: 0 });
    const opening = new Opening(c, () => LAPTOP);
    while (!opening.done) {
      expect(opening.glint).toBeNull();
      opening.update(STEP);
    }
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

  it('AC-9: after a skip its wake dies away as play begins, and does not vanish', () => {
    const { game, cfg } = makeGame();
    const opening = new Opening(cfg, () => LAPTOP);
    const view = new BoatWaterView(game, () => (opening.done ? null : opening.boat));
    const step = (): number => {
      opening.update(STEP);
      view.update(frame({ cfg, dt: STEP, time: opening.time }));
      return view.wake;
    };
    while (opening.time < 2.5) step();
    opening.skip();
    let was = step();
    expect(was).toBe(1);
    for (let i = 0; i < 60 * 12; i++) {
      const now = step();
      expect(now).toBeLessThanOrEqual(was);
      expect(was - now).toBeLessThan(0.1);
      was = now;
    }
    expect(was).toBe(0);
  });
});
