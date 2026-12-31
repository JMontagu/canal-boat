import { describe, expect, it } from 'vitest';
import { poseOn } from '../src/core/boatPose';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import type { PathBridge } from '../src/core/footpath';
import { dist } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { hullOutline } from '../src/core/hull';
import { bridgeNarrows } from '../src/core/narrows';
import { Softening } from '../src/core/softening';
import { dig, makeGame } from './helpers';

const R = DEFAULT_CONFIG.canal.minRadius;
/** Straight up to 0, then turning at the tightest radius for half a circle, then straight. */
const bend = (s: number): Pt => {
  if (s <= 0) return { x: s, z: 0 };
  const a = Math.min(s / R, Math.PI);
  const past = s - a * R;
  return { x: R * Math.sin(a) - past, z: R * (1 - Math.cos(a)) };
};
const boat = { ...DEFAULT_CONFIG.boat };

/** How far a point of the hull, `u` of its length from the bow, is from the bend's centre. */
const radiusAt = (bow: number, pivot: number, u: number): number => {
  const { pt, dir } = poseOn(bend, bow, boat.length, pivot);
  const fore = (0.5 - u) * boat.length;
  return Math.hypot(pt.x + dir.x * fore, pt.z + dir.z * fore - R);
};

/** A bridge over the middle of the bend. */
const bridge = (): PathBridge => {
  const at = R * (Math.PI / 2);
  const [a, b] = [bend(at - 0.1), bend(at + 0.1)];
  const len = dist(a, b);
  return {
    i: 0,
    at: bend(at),
    dir: { x: (b.x - a.x) / len, z: (b.z - a.z) / len },
    halfSpan: 3,
    width: DEFAULT_CONFIG.bridge.width,
    level: 0,
    t0: -Infinity,
  };
};

describe('the boat’s swing', () => {
  it('boat-and-completion AC-18: the point `pivot` along it has no sideways slip', () => {
    for (const pivot of [0.25, 0.33, 0.5]) {
      const bow = pivot * boat.length + 8;
      const point = (s: number): Pt => {
        const { pt, dir } = poseOn(bend, s, boat.length, pivot);
        const fore = (0.5 - pivot) * boat.length;
        return { x: pt.x + dir.x * fore, z: pt.z + dir.z * fore };
      };
      const [a, b] = [point(bow - 0.01), point(bow + 0.01)];
      const { dir } = poseOn(bend, bow, boat.length, pivot);
      const slip = Math.abs((b.x - a.x) * dir.z - (b.z - a.z) * dir.x) / dist(a, b);
      expect(slip).toBeLessThan(1e-3);
    }
  });

  it('boat-and-completion AC-18: so the stern swings wider than the bow', () => {
    const bow = boat.pivot * boat.length + 8;
    expect(radiusAt(bow, boat.pivot, 1)).toBeGreaterThan(radiusAt(bow, boat.pivot, 0) + 0.3);
  });

  it('boat-and-completion AC-18: gives up no swing on the tightest bend away from tight places', () => {
    const soft = new Softening();
    for (let bow = 0; bow < 25; bow += 0.5)
      expect(soft.pivotAt(bend, bow, boat, [], '')).toBe(boat.pivot);
  });

  it('boat-and-completion AC-18: turns nearer its middle by a bridge, never past it, with no jump', () => {
    // A wider hole than on a bend this tight would need, so that softening can make the difference.
    const cfg = cloneConfig(DEFAULT_CONFIG);
    cfg.bridge.channel = 3.6;
    const places = [bridgeNarrows(bridge(), cfg)];
    const soft = new Softening();
    let most = boat.pivot;
    let last: { pivot: number; pt: Pt; turn: number } | null = null;
    for (let bow = -5; bow < 30; bow += 0.05) {
      const pivot = soft.pivotAt(bend, bow, boat, places, '');
      expect(pivot).toBeGreaterThanOrEqual(boat.pivot);
      expect(pivot).toBeLessThanOrEqual(0.5);
      most = Math.max(most, pivot);
      const { pt, dir } = poseOn(bend, bow, boat.length, pivot);
      const turn = Math.atan2(dir.z, dir.x);
      if (last) {
        expect(Math.abs(pivot - last.pivot)).toBeLessThan(0.005);
        expect(dist(pt, last.pt)).toBeLessThan(0.15);
        expect(
          Math.abs(Math.atan2(Math.sin(turn - last.turn), Math.cos(turn - last.turn))),
        ).toBeLessThan(0.05);
      }
      last = { pivot, pt, turn };
    }
    expect(most).toBeGreaterThan(boat.pivot + 0.03);
    // And it has its own swing again well away.
    expect(soft.pivotAt(bend, 30, boat, places, '')).toBe(boat.pivot);
  });

  it('keeps its outline as long and as wide as the boat', () => {
    const pts = hullOutline({ pt: { x: 0, z: 0 }, dir: { x: 1, z: 0 } }, 9, 1.6);
    expect(Math.max(...pts.map((p) => p.x))).toBeCloseTo(4.5);
    expect(Math.min(...pts.map((p) => p.x))).toBeCloseTo(-4.5);
    expect(Math.max(...pts.map((p) => p.z))).toBeCloseTo(0.8);
  });
});

describe('the boat’s swing in a run', () => {
  it('boat-and-completion AC-21: a new `boat.pivot` moves the boat at once, mid-bend', () => {
    const { game, map, cfg } = makeGame(7);
    dig(game, map.route);
    game.toggleLock();
    const run = game.lockRun;
    // Somewhere the seed's route bends, well out from the lock.
    let bow = 14;
    const bending = (s: number): number => {
      const [a, b] = [run.pointAt(s - 6).dir, run.pointAt(s).dir];
      return Math.abs(a.x * b.z - a.z * b.x);
    };
    for (let s = 14; s < run.trackEnd - 4; s++) if (bending(s) > bending(bow)) bow = s;
    run.boat.s = bow;
    cfg.boat.pivot = 0.25;
    const front = run.boatPose();
    cfg.boat.pivot = 0.5;
    const middle = run.boatPose();
    expect(dist(front.pt, middle.pt)).toBeGreaterThan(0.01);
  });
});
