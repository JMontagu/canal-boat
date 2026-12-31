import { describe, expect, it } from 'vitest';
import { poseOn } from '../src/core/boatPose';
import { DEFAULT_CONFIG } from '../src/core/config';
import type { Pt } from '../src/core/heightmap';
import { rudderAngle } from '../src/core/helm';
import { dig, makeGame, settle, surveyDig } from './helpers';

const MAX = (DEFAULT_CONFIG.boat.rudderMax * Math.PI) / 180;
const boat = { ...DEFAULT_CONFIG.boat };

/** Straight along +z up to 0, then turning at radius `R` toward +x (`side` 1) or away (-1). */
const bend =
  (R: number, side = 1) =>
  (s: number): Pt => {
    if (s <= 0) return { x: 0, z: s };
    const a = s / R;
    return { x: side * R * (1 - Math.cos(a)), z: R * Math.sin(a) };
  };

const heading =
  (path: (s: number) => Pt) =>
  (x: number): number => {
    const { dir } = poseOn(path, x + boat.pivot * boat.length, boat.length, boat.pivot);
    return Math.atan2(dir.x, dir.z);
  };

const angle = (R: number, x: number, side = 1, cfg = boat): number =>
  rudderAngle(heading(bend(R, side)), x, 100, cfg, cfg.pivot);

describe('the helm', () => {
  it('boat-and-completion AC-16: lies in the middle on a straight', () => {
    expect(angle(5, -10)).toBeCloseTo(0, 6);
  });

  it('boat-and-completion AC-16: goes over with the turn, further for a sharper one, never past max', () => {
    // Mid-bend.
    const [tight, mid, gentle] = [angle(5, 8), angle(10, 8), angle(30, 8)];
    expect(tight).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(gentle);
    expect(gentle).toBeGreaterThan(0);
    expect(tight).toBeLessThanOrEqual(MAX);
    expect(angle(5, 8, -1)).toBeCloseTo(-tight, 6);
    expect(angle(0.5, 1)).toBeLessThanOrEqual(MAX);
  });

  it('boat-and-completion AC-17: starts to go over before the heading changes', () => {
    const head = heading(bend(8));
    let rudder = Infinity;
    let turn = Infinity;
    for (let x = -12; x < 4; x += 0.05) {
      if (rudder === Infinity && angle(8, x) > 1e-4) rudder = x;
      if (turn === Infinity && head(x) > 1e-4) turn = x;
    }
    expect(turn - rudder).toBeGreaterThan(0.6);
    expect(turn - rudder).toBeLessThan(boat.rudderLead + 0.1);
  });

  it('boat-and-completion AC-21: answers each setting at once, mid-bend', () => {
    const at = angle(12, 6);
    expect(angle(12, 6, 1, { ...boat, rudderSwing: 1 })).toBeLessThan(at);
    expect(angle(12, 6, 1, { ...boat, rudderMax: 20 })).toBeLessThan(at);
    const early = angle(8, -4.3, 1, { ...boat, rudderLead: 3 });
    expect(early).toBeGreaterThan(angle(8, -4.3));
  });
});

describe('the rudder in a run', () => {
  it('boat-and-completion AC-17: moves with no jump from frame to frame, on seeds 1 to 12', () => {
    let most = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { game, map } = makeGame(seed);
      dig(game, map.route);
      if (!game.site.connectedToDock) surveyDig(game, game.site.dockPoint);
      game.toggleLock();
      const run = game.lockRun;
      let last = 0;
      for (let i = 0; i < 60 * 300 && run.boat.phase !== 'gone'; i++) {
        game.update(1 / 60);
        const now = run.rudder;
        expect(Math.abs(now - last), `seed ${seed} at ${run.boat.s}`).toBeLessThan(0.05);
        expect(Math.abs(now)).toBeLessThanOrEqual(MAX);
        most = Math.max(most, Math.abs(now));
        last = now;
      }
      expect(run.boat.phase).toBe('gone');
    }
    expect(most).toBeGreaterThan(0.1);
  }, 120_000);

  it('boat-and-completion AC-16: is in the middle in the lock, and eases there when the boat stops', () => {
    const { game, map } = makeGame(7);
    dig(game, map.route.slice(0, Math.floor(map.route.length / 2)));
    // A hard turn at the end, so the boat stops on a bend.
    const end = game.site.path.end as Pt;
    const prev = game.site.path.samples.at(-4) as Pt;
    const len = Math.hypot(end.x - prev.x, end.z - prev.z);
    const [dx, dz] = [(end.x - prev.x) / len, (end.z - prev.z) / len];
    surveyDig(game, { x: end.x + dx * 5 - dz * 9, z: end.z + dz * 5 + dx * 9 });
    const run = game.lockRun;
    expect(run.rudder).toBe(0);
    game.toggleLock();
    let swung = 0;
    for (let i = 0; i < 60 * 120; i++) {
      game.update(1 / 60);
      swung = Math.max(swung, Math.abs(run.rudder));
    }
    expect(swung).toBeGreaterThan(0.2);
    settle(game);
    for (let i = 0; i < 60; i++) game.update(1 / 60);
    expect(run.boat.moving).toBe(false);
    expect(run.rudder).toBe(0);
  });
});
