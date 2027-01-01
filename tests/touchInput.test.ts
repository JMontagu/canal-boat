import { describe, expect, it, vi } from 'vitest';
import type { Pt } from '../src/core/heightmap';
import { TouchInput, type Screen, type TouchHost } from '../src/ui/touchInput';
import * as THREE from 'three';
import { guideStateFor, reachHoldFor } from '../src/view/guideState';
import { ReachWash } from '../src/view/reachWash';
import { frame, makeGame } from './helpers';

/** Pixels to a map unit on the fake screen, which looks straight down with the canal end at C. */
const K = 10;
const C = { x: 200, y: 400 };

function setup(seed = 7) {
  const g = makeGame(seed);
  const { game, cfg } = g;
  const end = game.site.path.end as Pt;
  const h = game.site.map.lock.dir;
  const toScreen = (p: Pt): Screen => ({ x: C.x + (p.x - end.x) * K, y: C.y + (p.z - end.z) * K });
  const toGround = (s: Screen): Pt => ({ x: end.x + (s.x - C.x) / K, z: end.z + (s.y - C.y) / K });
  const lock = game.site.map.lock.pos;
  const host: TouchHost = {
    ground: (s) => toGround(s),
    screen: (p) => toScreen(p),
    ring: () => {
      const at = game.site.path.end;
      return at ? toScreen(at) : null;
    },
    seal: () => (game.sealPoint ? toScreen(game.sealPoint) : null),
    hitsLockOrBoat: (s) => {
      const at = toScreen(lock);
      return Math.hypot(s.x - at.x, s.y - at.y) < 12;
    },
    drag: vi.fn(),
    twoFinger: vi.fn(),
    cameraMoving: () => false,
    poke: () => {},
  };
  const touch = new TouchInput(() => game, cfg, host);
  /** The point `d` units ahead of the end, and `l` to one side. */
  const ahead = (d: number, l = 0): Pt => ({
    x: end.x + h.x * d - h.z * l,
    z: end.z + h.z * d + h.x * l,
  });
  let clock = 0;
  const tap = (s: Screen, id = 1): void => {
    clock += 1;
    touch.down(id, s, clock);
    touch.up(id, s, clock + 0.05);
  };
  /** One finger sliding along `path`, then lifting. */
  const slide = (path: Screen[], id = 1, lift = true): void => {
    clock += 1;
    touch.down(id, path[0] as Screen, clock);
    for (const s of path.slice(1)) touch.move(id, s, (clock += 0.02));
    if (lift) touch.up(id, path[path.length - 1] as Screen, (clock += 0.02));
  };
  /** Where the finger must be for the target to be held at `p`, `touchLift` above it. */
  const under = (p: Pt): Screen => {
    const s = toScreen(p);
    return { x: s.x, y: s.y + cfg.survey.touchLift };
  };
  return { ...g, end, host, touch, toScreen, toGround, ahead, tap, slide, under, lock };
}

const pickUp = (s: ReturnType<typeof setup>): void => s.tap(s.toScreen(s.end));

describe('TouchInput: picking up the canal end', () => {
  it('survey AC-10: a tap on the canal end, within the touch snap, starts a survey', () => {
    const s = setup();
    const onStart = vi.fn();
    s.game.events.onSurveyStart = onStart;
    s.tap({ x: C.x + s.cfg.survey.touchSnap - 2, y: C.y });
    expect(s.game.phase).toBe('surveying');
    expect(s.touch.held).toBe(true);
    expect(s.touch.aimed).toBe(false);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('survey AC-10: a tap elsewhere, or a slide from the end, starts nothing', () => {
    const s = setup();
    s.tap({ x: C.x + s.cfg.survey.touchSnap + 4, y: C.y });
    expect(s.game.phase).toBe('idle');
    s.slide([C, { x: C.x + 30, y: C.y + 30 }]);
    expect(s.game.phase).toBe('idle');
    expect(s.touch.held).toBe(false);
  });

  it('survey AC-10: the touch snap is read at each touch', () => {
    const s = setup();
    s.cfg.survey.touchSnap = 60;
    s.tap({ x: C.x + 50, y: C.y });
    expect(s.game.phase).toBe('surveying');
  });

  it('survey AC-31: a press does nothing until it is released, however long it is held', () => {
    const s = setup();
    s.touch.down(1, C, 10);
    expect(s.game.phase).toBe('idle');
    expect(s.touch.pressing).toBe('ring');
    s.touch.up(1, C, 20);
    expect(s.game.phase).toBe('surveying');
    s.touch.down(1, C, 30);
    expect(s.game.phase).toBe('surveying');
    s.touch.up(1, C, 40);
    expect(s.game.phase).toBe('idle');
  });

  it('survey AC-32: sliding off the ring abandons the press, and the finger pans or aims', () => {
    const s = setup();
    const off = { x: C.x + s.cfg.survey.touchSnap + 10, y: C.y };
    const on = { x: off.x + 20, y: C.y };
    s.slide([C, off, on, C]);
    expect(s.game.phase).toBe('idle');
    expect(s.host.drag).toHaveBeenCalledWith(off, on);
    pickUp(s);
    s.slide([C, s.under(s.ahead(9)), s.under(s.ahead(12))]);
    expect(s.game.phase).toBe('surveying');
    expect(s.game.survey?.target.x).toBeCloseTo(s.ahead(12).x);
  });

  it('survey AC-32: a second finger, an interruption or Esc abandons the press', () => {
    const interrupts: Array<(s: ReturnType<typeof setup>) => void> = [
      (s) => s.touch.down(2, { x: 50, y: 50 }, 1),
      (s) => s.touch.cancel(1),
      (s) => s.touch.abandonPress(),
    ];
    for (const interrupt of interrupts) {
      for (const surveying of [false, true]) {
        const s = setup();
        if (surveying) pickUp(s);
        s.touch.down(1, C, 1);
        interrupt(s);
        expect(s.touch.pressing).toBeNull();
        s.touch.up(1, C, 1.1);
        expect(s.game.phase).toBe(surveying ? 'surveying' : 'idle');
      }
    }
  });
});

describe('TouchInput: aiming', () => {
  it('survey AC-11, AC-12: a slide aims the line at the land touchLift above the fingertip, as the cursor would', () => {
    const s = setup();
    const cursor = setup();
    pickUp(s);
    cursor.game.beginSurvey(cursor.end);
    const at = s.ahead(14, 3);
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(9, 1)), s.under(at)], 1, false);
    const plan = s.game.survey;
    expect(plan?.target.x).toBeCloseTo(at.x);
    expect(plan?.target.z).toBeCloseTo(at.z);
    // The same line as a cursor there: the same reach and gravity.
    const byCursor = cursor.game.updateSurvey(plan?.target as Pt);
    expect(plan?.points).toEqual(byCursor?.points);
    expect(plan?.status).toBe(byCursor?.status);
    expect(s.touch.aimed).toBe(true);
  });

  it('survey AC-11: a slide toward the dock snaps onto it', () => {
    const s = setup();
    pickUp(s);
    const dock = s.game.site.dockPoint;
    const nearDock = { x: dock.x + 1, z: dock.z + 1 };
    s.slide([s.under(s.ahead(3)), s.under(nearDock)]);
    expect(s.game.survey?.target).toEqual(dock);
  });

  it('survey AC-11, AC-12: a tap away from the stake puts the target exactly at the tap', () => {
    const s = setup();
    pickUp(s);
    const at = s.ahead(12, -2);
    s.tap(s.toScreen(at));
    expect(s.game.survey?.target.x).toBeCloseTo(at.x);
    expect(s.game.survey?.target.z).toBeCloseTo(at.z);
  });

  it('survey AC-12: the lift is read at each touch', () => {
    const s = setup();
    pickUp(s);
    s.cfg.survey.touchLift = 0;
    const at = s.ahead(10);
    s.slide([s.toScreen(s.ahead(5)), s.toScreen(at)]);
    expect(s.game.survey?.target.z).toBeCloseTo(at.z);
    expect(s.game.survey?.target.x).toBeCloseTo(at.x);
  });

  it('survey AC-13: lifting the finger leaves the line surveyed, not approved, and digs nothing', () => {
    const s = setup();
    const samples = s.game.site.path.length;
    pickUp(s);
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(12))]);
    expect(s.game.phase).toBe('surveying');
    expect(s.game.survey?.points.length).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) s.game.update(0.1);
    expect(s.game.site.path.length).toBe(samples);
    expect(s.touch.held).toBe(true);
  });
});

describe('TouchInput: approving and putting down', () => {
  it('survey AC-14: a tap places the line, and a tap on its seal approves it', () => {
    const s = setup();
    pickUp(s);
    s.tap(s.toScreen(s.ahead(12)));
    expect(s.game.phase).toBe('surveying');
    const seal = s.toScreen(s.game.sealPoint as Pt);
    s.tap({ x: seal.x + s.cfg.survey.touchSnap - 4, y: seal.y });
    expect(['clearing', 'digging']).toContain(s.game.phase);
    expect(s.touch.held).toBe(false);
  });

  it('survey AC-14: a line that cannot be dug has no seal and stays surveyed', () => {
    const s = setup();
    pickUp(s);
    // Beside the end, inside a turning circle: out of reach.
    const at = s.ahead(1, 4);
    s.tap(s.toScreen(at));
    expect(s.game.survey?.status).toBe('tooTight');
    expect(s.game.sealPoint).toBeNull();
    s.tap(s.toScreen(at));
    expect(s.game.phase).toBe('surveying');
    expect(s.touch.held).toBe(true);
  });

  it('survey AC-23: no seal before the first aim or while aiming; lifting places it', () => {
    const s = setup();
    pickUp(s);
    expect(s.game.sealPoint).toBeNull();
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(12))], 1, false);
    expect(s.game.sealPoint).toBeNull();
    s.touch.up(1, s.under(s.ahead(12)), 50);
    expect(s.game.sealPoint).not.toBeNull();
    s.tap(s.toScreen(s.end));
    expect(s.game.sealPoint).toBeNull();
  });

  it('survey AC-33: a held seal digs nothing, and an abandoned press leaves the plan placed', () => {
    const interrupts: Array<(s: ReturnType<typeof setup>) => void> = [
      (s) => s.touch.down(2, { x: 50, y: 50 }, 2),
      (s) => s.touch.cancel(1),
      (s) => s.touch.abandonPress(),
    ];
    for (const interrupt of interrupts) {
      const s = setup();
      pickUp(s);
      s.tap(s.toScreen(s.ahead(12)));
      const placed = s.game.sealPoint;
      s.touch.down(1, s.toScreen(placed as Pt), 1);
      expect(s.touch.pressing).toBe('seal');
      for (let i = 0; i < 20; i++) s.game.update(0.1);
      expect(s.game.phase).toBe('surveying');
      interrupt(s);
      expect(s.touch.pressing).toBeNull();
      s.touch.up(1, s.toScreen(placed as Pt), 3);
      expect(s.game.phase).toBe('surveying');
      expect(s.game.sealPoint).toBe(placed);
    }
  });

  it('survey AC-33: a finger that slides off the seal aims the line anew', () => {
    const s = setup();
    pickUp(s);
    s.tap(s.toScreen(s.ahead(12)));
    const at = s.ahead(16, -2);
    s.slide([s.toScreen(s.game.sealPoint as Pt), s.under(at)]);
    expect(s.game.phase).toBe('surveying');
    expect(s.game.sealPoint).not.toBeNull();
    expect(s.game.survey?.target.x).toBeCloseTo(at.x);
  });

  it('survey AC-15: a tap on the canal end while held cancels the survey and leaves the canal alone', () => {
    const s = setup();
    const samples = s.game.site.path.length;
    const onCancel = vi.fn();
    s.game.events.onSurveyCancel = onCancel;
    pickUp(s);
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(12))]);
    s.tap(s.toScreen(s.end));
    expect(s.game.phase).toBe('idle');
    expect(s.touch.held).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(s.game.site.path.length).toBe(samples);
  });

  it('survey AC-17: the end is no longer held once undo cancels the survey', () => {
    const s = setup();
    pickUp(s);
    s.game.undo();
    expect(s.touch.held).toBe(false);
    expect(s.touch.aimed).toBe(false);
  });
});

describe('TouchInput: two fingers', () => {
  it('survey AC-16: a second finger during an aim puts the line back and keeps the end held', () => {
    const s = setup();
    pickUp(s);
    const first = s.ahead(10, 2);
    s.tap(s.toScreen(first));
    const before = s.game.survey?.points;
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(14, -4))], 1, false);
    expect(s.game.survey?.points).not.toEqual(before);
    s.touch.down(2, { x: 300, y: 300 }, 100);
    expect(s.game.survey?.points).toEqual(before);
    expect(s.touch.held).toBe(true);
    // The fingers then move the camera, and the line stays put.
    s.touch.move(2, { x: 320, y: 280 }, 100.1);
    s.touch.move(1, { x: 150, y: 600 }, 100.2);
    expect(s.host.twoFinger).toHaveBeenCalled();
    expect(s.game.survey?.points).toEqual(before);
    s.touch.up(1, { x: 150, y: 600 }, 100.3);
    s.touch.up(2, { x: 320, y: 280 }, 100.3);
    expect(s.game.phase).toBe('surveying');
  });

  it('survey AC-16: a second finger during the first aim puts the line back to just picked up', () => {
    const s = setup();
    pickUp(s);
    const start = s.game.survey?.points;
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(14))], 1, false);
    s.touch.down(2, { x: 300, y: 300 }, 100);
    expect(s.game.survey?.points).toEqual(start);
    expect(s.touch.aimed).toBe(false);
  });

  it('camera-and-controls AC-9: a two-finger touch never starts, approves or re-aims a survey', () => {
    const s = setup();
    const samples = s.game.site.path.length;
    // On the canal end: no survey starts.
    s.touch.down(1, C, 1);
    s.touch.down(2, { x: C.x + 5, y: C.y }, 1.01);
    s.touch.up(1, C, 1.05);
    s.touch.up(2, { x: C.x + 5, y: C.y }, 1.05);
    expect(s.game.phase).toBe('idle');
    // Held, two quick fingers on the stake neither approve nor re-aim the line.
    pickUp(s);
    const at = s.ahead(12);
    s.tap(s.toScreen(at));
    const plan = s.game.survey?.points;
    const stake = s.toScreen(at);
    s.touch.down(1, stake, 5);
    s.touch.down(2, { x: stake.x + 40, y: stake.y }, 5.01);
    s.touch.move(1, { x: stake.x - 30, y: stake.y + 30 }, 5.02);
    s.touch.up(1, stake, 5.05);
    s.touch.up(2, stake, 5.05);
    expect(s.game.phase).toBe('surveying');
    expect(s.game.survey?.points).toEqual(plan);
    expect(s.game.site.path.length).toBe(samples);
  });

  it('camera-and-controls AC-7: two fingers pan once their middle moves further than a tap', () => {
    const s = setup();
    const twoFinger = s.host.twoFinger as ReturnType<typeof vi.fn>;
    s.touch.down(1, { x: 100, y: 100 }, 1);
    s.touch.down(2, { x: 200, y: 100 }, 1);
    // A pinch about the same middle: not a pan.
    s.touch.move(1, { x: 90, y: 100 }, 1.1);
    s.touch.move(2, { x: 210, y: 100 }, 1.1);
    expect(twoFinger.mock.calls.every((c) => c[4] === false)).toBe(true);
    s.touch.move(1, { x: 90, y: 160 }, 1.2);
    s.touch.move(2, { x: 210, y: 160 }, 1.2);
    expect(twoFinger.mock.calls[twoFinger.mock.calls.length - 1]?.[4]).toBe(true);
  });
});

describe('TouchInput: not holding the end', () => {
  it('camera-and-controls AC-10: a one-finger drag pans and starts no survey', () => {
    const s = setup();
    s.slide([
      { x: 100, y: 500 },
      { x: 140, y: 520 },
      { x: 180, y: 560 },
    ]);
    expect(s.host.drag).toHaveBeenCalled();
    const first = (s.host.drag as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(first?.[0]).toEqual({ x: 100, y: 500 });
    expect(s.game.phase).toBe('idle');
  });

  it('camera-and-controls AC-10: while the end is held, one finger aims instead of panning', () => {
    const s = setup();
    pickUp(s);
    s.slide([s.under(s.ahead(4)), s.under(s.ahead(12))]);
    expect(s.host.drag).not.toHaveBeenCalled();
  });

  it('survey AC-20: a tap on the lock works the weir while the end is not held, and aims while it is', () => {
    const s = setup();
    const toggle = vi.spyOn(s.game, 'toggleLock');
    s.tap(s.toScreen(s.lock));
    expect(toggle).toHaveBeenCalledTimes(1);
    s.game.toggleLock();
    for (let i = 0; i < 400 && s.game.lockRun.water.blocksEditing; i++) s.game.update(0.1);
    toggle.mockClear();
    expect(s.game.lockRun.water.blocksEditing).toBe(false);
    pickUp(s);
    s.tap(s.toScreen(s.lock));
    expect(toggle).not.toHaveBeenCalled();
    expect(s.game.phase).toBe('surveying');
    expect(s.game.survey?.target.x).toBeCloseTo(s.lock.x);
    expect(s.game.survey?.target.z).toBeCloseTo(s.lock.z);
  });
});

describe('TouchInput: the pick-up look', () => {
  /** Is the pick-up look showing, once settled: the reach wash, and the line ahead until aimed? */
  const look = (s: ReturnType<typeof setup>, wash: ReachWash) => {
    const state = guideStateFor(s.game, null, s.touch);
    wash.hold = reachHoldFor(state, s.touch);
    wash.update(frame({ dt: 10 }));
    return { wash: wash.mesh.visible, line: state.holdLine };
  };

  it('survey AC-17: shows while the end is held, and goes when the survey is approved', () => {
    const s = setup();
    const wash = new ReachWash(new THREE.PlaneGeometry(1, 1));
    expect(look(s, wash)).toEqual({ wash: false, line: false });
    pickUp(s);
    expect(look(s, wash)).toEqual({ wash: true, line: true });
    const at = s.ahead(12);
    s.tap(s.toScreen(at));
    expect(look(s, wash)).toEqual({ wash: true, line: false });
    s.tap(s.toScreen(s.game.sealPoint as Pt));
    expect(look(s, wash)).toEqual({ wash: false, line: false });
  });

  it('survey AC-17: goes when the survey is cancelled by a tap on the end, or by undo', () => {
    const s = setup();
    const wash = new ReachWash(new THREE.PlaneGeometry(1, 1));
    pickUp(s);
    expect(look(s, wash).wash).toBe(true);
    s.tap(s.toScreen(s.end));
    expect(look(s, wash)).toEqual({ wash: false, line: false });
    pickUp(s);
    expect(look(s, wash).wash).toBe(true);
    s.game.undo();
    expect(look(s, wash)).toEqual({ wash: false, line: false });
  });

  it('survey AC-17: a cursor survey shows no pick-up look', () => {
    const s = setup();
    const wash = new ReachWash(new THREE.PlaneGeometry(1, 1));
    s.game.beginSurvey(s.end);
    expect(look(s, wash)).toEqual({ wash: false, line: false });
  });
});

describe('TouchInput: while the camera moves by itself', () => {
  /** The land sliding `by` across the screen under the fingers. */
  function moving() {
    const s = setup();
    let by = 0;
    const { host } = s;
    const still = { ...host };
    const shift = (p: Screen | null): Screen | null => p && { x: p.x + by, y: p.y };
    host.ground = (p) => still.ground({ x: p.x - by, y: p.y });
    host.ring = () => shift(still.ring());
    host.seal = () => shift(still.seal());
    host.cameraMoving = () => true;
    return { ...s, slideLand: (d: number) => (by += d) };
  }
  const lineEnd = (s: ReturnType<typeof setup>): Pt => s.game.survey!.points.at(-1) as Pt;

  it('opening AC-22: the line stays above a still finger, and lifting places it there', () => {
    const s = moving();
    pickUp(s);
    const at = s.under(s.ahead(14));
    s.slide([{ x: at.x - 30, y: at.y }, at], 1, false);
    const before = lineEnd(s);
    s.slideLand(-20);
    expect(lineEnd(s)).toEqual(before);
    s.touch.reaim();
    const aimed = s.host.ground({ x: at.x, y: at.y - s.cfg.survey.touchLift })!;
    expect(Math.hypot(lineEnd(s).x - aimed.x, lineEnd(s).z - aimed.z)).toBeLessThan(0.6);
    expect(Math.hypot(lineEnd(s).x - before.x, lineEnd(s).z - before.z)).toBeGreaterThan(1);
    s.touch.up(1, at, 99);
    expect(s.game.sealPoint).not.toBeNull();
    // Lifted, it has placed the line, which stays on its land.
    const placed = lineEnd(s);
    s.slideLand(-20);
    s.touch.reaim();
    expect(lineEnd(s)).toEqual(placed);
  });

  it('opening AC-22: a still press on the ring or the seal counts as they move away', () => {
    const s = moving();
    pickUp(s);
    s.tap(s.toScreen(s.ahead(14)));
    const seal = s.host.seal()!;
    s.touch.down(1, seal, 50);
    s.slideLand(200);
    s.touch.up(1, seal, 51);
    expect(s.game.phase).not.toBe('surveying');
    expect(s.game.phase).not.toBe('idle');

    const t = moving();
    pickUp(t);
    const ring = t.host.ring()!;
    t.touch.down(1, ring, 50);
    t.slideLand(200);
    t.touch.move(1, { x: ring.x + 3, y: ring.y }, 50.5);
    t.touch.up(1, { x: ring.x + 3, y: ring.y }, 51);
    expect(t.game.phase).toBe('idle');
  });
});
