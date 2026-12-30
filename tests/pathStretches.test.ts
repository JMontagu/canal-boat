import { describe, expect, it } from 'vitest';
import { reroutedPath } from '../src/core/changes';
import type { Pt } from '../src/core/heightmap';
import {
  progress,
  stretchesMoving,
  stretchesOf,
  wornLines,
  type WornLine,
} from '../src/core/pathStretches';
import { pathWear } from '../src/core/pathWear';
import { makeGame, dig, surveyDig } from './helpers';

/** A straight path along x, and a re-route that bows out to z = 3 for |x| < 5. */
const before: Pt[] = Array.from({ length: 41 }, (_, i) => ({ x: i - 20, z: 0 }));
const after: Pt[] = before.map((p) => (Math.abs(p.x) < 5 ? { x: p.x, z: 3 } : p));
const bridge = { at: { x: 0, z: 3 }, t0: 10 };
const START = 4;
const RISE = 1;
const TAKES = { wall: RISE, bridge: RISE };
const SCAR = 0.25;
const stretches = stretchesOf(before, after, [bridge], START);

const hasPoint = (lines: WornLine[], f: (p: Pt) => boolean): boolean =>
  lines.some((l) => l.points.some(f));
const onBow = (p: Pt): boolean => p.z > 0.5 && Math.abs(p.x) < 4.5;
const oldOf = (lines: WornLine[]): WornLine | undefined =>
  lines.find((l) => l.points.some((p) => p.z === 0 && Math.abs(p.x) < 4.5) && l.strength < 1);
const length = (pts: readonly Pt[]): number =>
  pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i]!.x, p.z - pts[i]!.z), 0);

describe('re-routed stretches (village-path AC-14, AC-15)', () => {
  it('finds the old stretch and the fresh one, each ending on the path they share', () => {
    const fresh = stretches.filter((s) => s.kind === 'fresh');
    const old = stretches.filter((s) => s.kind === 'old');
    expect(fresh).toHaveLength(1);
    expect(old).toHaveLength(1);
    for (const s of [...fresh, ...old]) {
      expect(s.points[0]).toEqual({ x: -5, z: 0 });
      expect(s.points.at(-1)).toEqual({ x: 5, z: 0 });
      expect(s.start).toBe(START);
      expect(s.t0).toBe(bridge.t0);
    }
    // The fresh stretch meets at the bridge, half-way along the bow.
    expect(fresh[0]!.meet).toBeCloseTo(length(fresh[0]!.points) / 2, 6);
  });

  it('AC-15: the fresh stretch is not drawn before the masons begin the line', () => {
    const lines = wornLines(after, stretches, START - 1, TAKES, SCAR);
    expect(hasPoint(lines, onBow)).toBe(false);
    // The old stretch is still the path itself.
    expect(oldOf(lines)).toBeUndefined();
    expect(lines.find((l) => l.points.some((p) => p.z === 0 && p.x === 0))?.strength).toBe(1);
    // The rest of the path is drawn on both sides.
    expect(hasPoint(lines, (p) => p.x === -15)).toBe(true);
    expect(hasPoint(lines, (p) => p.x === 15)).toBe(true);
  });

  it('AC-15: it grows from both ends toward the bridge as the old stretch fades', () => {
    const mid = START + (bridge.t0 + RISE - START) / 2;
    const lines = wornLines(after, stretches, mid, TAKES, SCAR);
    const grown = lines.filter((l) => l.strength === 1 && l.points.some(onBow));
    expect(grown).toHaveLength(2);
    const fresh = stretches.find((s) => s.kind === 'fresh')!;
    for (const g of grown) {
      // Half of each half, from the end where the stretch leaves the old line.
      expect(length(g.points)).toBeCloseTo(fresh.meet / 2, 6);
      expect(Math.abs(g.points[0]!.x) === 5 || Math.abs(g.points.at(-1)!.x) === 5).toBe(true);
    }
    // Not yet at the bridge.
    expect(hasPoint(grown, (p) => Math.hypot(p.x - bridge.at.x, p.z - bridge.at.z) < 1)).toBe(
      false,
    );
    expect(oldOf(lines)?.strength).toBeCloseTo(1 + (SCAR - 1) / 2, 6);
    expect(stretchesMoving(stretches, mid, TAKES)).toBe(true);
  });

  it('AC-15, AC-14: complete when the bridge has risen, with the old stretch a scar', () => {
    const lines = wornLines(after, stretches, bridge.t0 + RISE, TAKES, SCAR);
    // The whole path is one line again, through the bridge.
    const path = lines.filter((l) => l.strength === 1);
    expect(path).toHaveLength(1);
    expect(path[0]!.points).toEqual(after);
    expect(oldOf(lines)?.strength).toBeCloseTo(SCAR, 6);
    expect(stretchesMoving(stretches, bridge.t0 + RISE, TAKES)).toBe(false);
    // With no scar, the old line leaves no trace.
    expect(wornLines(after, stretches, 99, TAKES, 0)).toHaveLength(1);
  });

  it('the growth is timed by the rise time it is drawn with', () => {
    const s = stretches[0]!;
    expect(progress(s, bridge.t0 + 1, { wall: 1, bridge: 1 })).toBe(1);
    expect(progress(s, bridge.t0 + 1, { wall: 3, bridge: 3 })).toBeLessThan(1);
  });

  it('AC-15: redone, the fresh stretch and the scar show whole at once', () => {
    const fp = makeGame(1).game.site.footpath;
    reroutedPath(before, after, stretches).apply({ footpath: fp } as never);
    expect(fp.points).toEqual(after);
    for (const s of fp.stretches) expect(progress(s, 0, TAKES)).toBe(1);
    const lines = wornLines(fp.points, fp.stretches, 0, TAKES, SCAR);
    expect(lines.filter((l) => l.strength === 1)).toHaveLength(1);
    expect(oldOf(lines)?.strength).toBeCloseTo(SCAR, 6);
  });

  it('AC-14: the scar is painted into the ground at its strength', () => {
    const { map } = makeGame(1);
    const wear = pathWear(map.hm, wornLines(after, stretches, 99, TAKES, SCAR), 1.6);
    const at = (x: number, z: number): [number, number] => {
      const k = (Math.round(map.hm.gridX(z)) * map.hm.n + Math.round(map.hm.gridX(x))) * 2;
      return [wear[k]!, wear[k + 1]!];
    };
    expect(at(0, 0)).toEqual([1, SCAR]);
    expect(at(0, 3)).toEqual([1, 1]);
    expect(at(-15, 0)).toEqual([1, 1]);
  });
});

describe('re-routes in a dug route (village-path AC-14, AC-15)', () => {
  it('each re-route leaves an old stretch and lays a fresh one, timed by the masons; undo clears them', () => {
    const { game, map } = makeGame(7, (c) => (c.path.enabled = true));
    const fp = game.site.footpath;
    dig(game, map.route);
    if (!game.site.connectedToDock) surveyDig(game, game.site.dockPoint);
    expect(fp.bridges.length).toBeGreaterThan(0);
    const kinds = new Set(fp.stretches.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['old', 'fresh']));
    const bridgeTimes = new Set(fp.bridges.map((b) => b.t0));
    for (const s of fp.stretches) {
      expect(s.start).toBeLessThanOrEqual(s.t0);
      expect(Number.isFinite(s.start)).toBe(true);
      if (s.kind === 'fresh') {
        // Fresh stretches are part of the path as it now runs.
        const known = new Set(fp.points.map((p) => `${p.x},${p.z}`));
        for (const p of s.points) expect(known.has(`${p.x},${p.z}`)).toBe(true);
      }
    }
    // Each stretch is timed by a bridge, or by a re-route along the bank.
    expect(fp.stretches.some((s) => bridgeTimes.has(s.t0))).toBe(true);

    while (game.undo());
    expect(fp.stretches).toHaveLength(0);
    while (game.redo());
    expect(fp.stretches.length).toBeGreaterThan(0);
    for (const s of fp.stretches) expect(s.t0).toBe(-Infinity);
  });
});
