import { describe, expect, it } from 'vitest';
import { Boat, LOCK_BOW, type BoatContext } from '../src/core/boat';

const ctx = (over: Partial<BoatContext> = {}): BoatContext => ({
  waterOpen: true,
  frontDist: 0,
  reachDist: 30,
  speed: 4,
  delay: 3,
  ...over,
});

describe('Boat', () => {
  it('boat-and-completion AC-1: waits until the front is a delay ahead of its bow', () => {
    const b = new Boat();
    b.update(1, ctx({ frontDist: LOCK_BOW + 3 }));
    expect(b.s).toBe(LOCK_BOW);
    expect(b.moving).toBe(false);
    b.update(1, ctx({ frontDist: LOCK_BOW + 5 }));
    expect(b.s).toBeCloseTo(LOCK_BOW + 2);
    expect(b.moving).toBe(true);
    b.update(1, ctx({ frontDist: LOCK_BOW + 5 }));
    expect(b.moving).toBe(false);
  });

  it('boat-and-completion AC-1: its bow never passes the fill front', () => {
    const b = new Boat();
    b.update(10, ctx({ frontDist: 8 }));
    expect(b.s).toBeCloseTo(5);
  });

  it('stops at the last wet cell', () => {
    const b = new Boat();
    for (let i = 0; i < 100; i++) b.update(0.5, ctx({ frontDist: 100, reachDist: 12 }));
    expect(b.s).toBe(12);
  });

  it('fades out and returns to the lock when the water closes', () => {
    const b = new Boat();
    b.update(1, ctx({ frontDist: 20 }));
    expect(b.s).toBeGreaterThan(LOCK_BOW);
    b.update(0.3, ctx({ waterOpen: false }));
    expect(b.alpha).toBeLessThan(1);
    expect(b.s).toBeGreaterThan(LOCK_BOW);
    b.update(0.5, ctx({ waterOpen: false }));
    expect(b.s).toBe(LOCK_BOW);
    b.update(1, ctx({ waterOpen: false }));
    expect(b.alpha).toBe(1);
  });
});

describe('Boat at the dock', () => {
  const run = (over: Partial<BoatContext> = {}): BoatContext => ({
    waterOpen: true,
    frontDist: 100,
    reachDist: 20,
    speed: 4,
    delay: 3,
    moorDist: 20,
    exitDist: 40,
    unloadTime: 3,
    ...over,
  });
  const tick = (b: Boat, seconds: number, ctx: BoatContext, dt = 0.05): void => {
    for (let t = 0; t < seconds; t += dt) b.update(dt, ctx);
  };

  const toMoor = (b: Boat, ctx: BoatContext = run()): void => {
    for (let i = 0; i < 2000 && b.phase !== 'moored'; i++) b.update(0.05, ctx);
  };
  const toDeparting = (b: Boat, ctx: BoatContext = run()): void => {
    for (let i = 0; i < 2000 && b.phase !== 'departing'; i++) b.update(0.05, ctx);
  };

  it('moors at the dock, stays while the passengers get off, then carries on', () => {
    const b = new Boat();
    toMoor(b);
    expect(b.phase).toBe('moored');
    expect(b.arrived).toBe(true);
    expect(b.s).toBeCloseTo(20);
    tick(b, 2, run());
    expect(b.phase).toBe('moored');
    expect(b.s).toBeCloseTo(20);
    tick(b, 1.2, run());
    expect(b.phase).toBe('departing');
    tick(b, 2, run());
    expect(b.s).toBeGreaterThan(24);
    expect(b.arrived).toBe(true);
  });

  it('times the unloading, and stays moored for the unloading time', () => {
    const b = new Boat();
    while (b.phase !== 'moored') b.update(0.05, run());
    let t = 0;
    while (b.phase === 'moored') {
      b.update(0.05, run());
      t += 0.05;
    }
    expect(t).toBeGreaterThan(2.9);
    expect(t).toBeLessThan(3.2);
  });

  it('leaves the map: fades out over the last stretch and is gone at the end', () => {
    const b = new Boat();
    toDeparting(b);
    expect(b.phase).toBe('departing');
    let sawFade = false;
    for (let i = 0; i < 400 && b.phase !== 'gone'; i++) {
      b.update(0.05, run());
      if (b.alpha > 0.05 && b.alpha < 0.95) sawFade = true;
    }
    expect(sawFade).toBe(true);
    expect(b.phase).toBe('gone');
    expect(b.s).toBeCloseTo(40);
    expect(b.alpha).toBe(0);
    tick(b, 2, run());
    expect(b.s).toBeCloseTo(40);
  });

  it('never moors when the canal is not joined to the dock', () => {
    const b = new Boat();
    tick(b, 20, run({ moorDist: undefined, exitDist: undefined, reachDist: 20 }));
    expect(b.phase).toBe('sailing');
    expect(b.arrived).toBe(false);
    expect(b.s).toBeCloseTo(20);
  });

  it('never moors when the water stops short of the dock', () => {
    const b = new Boat();
    tick(b, 20, run({ reachDist: 12 }));
    expect(b.s).toBeCloseTo(12);
    expect(b.arrived).toBe(false);
  });

  it('does not sail past the water front on the way out', () => {
    const b = new Boat();
    toDeparting(b);
    tick(b, 3, run({ frontDist: 26 }));
    expect(b.s).toBeLessThanOrEqual(23 + 1e-6);
    expect(b.s).toBeGreaterThan(22);
  });

  it('sets off at once when there is no unloading time', () => {
    const b = new Boat();
    while (!b.arrived) b.update(0.05, run({ unloadTime: 0 }));
    b.update(0.05, run({ unloadTime: 0 }));
    expect(b.phase).toBe('departing');
  });

  it('returns to the lock when the lock closes, from any stage', () => {
    for (const stage of [4, 8, 12, 25]) {
      const b = new Boat();
      tick(b, stage, run());
      expect(b.s).toBeGreaterThan(LOCK_BOW);
      tick(b, 1.5, run({ waterOpen: false }));
      expect(b.s).toBe(LOCK_BOW);
      expect(b.phase).toBe('waiting');
      expect(b.arrived).toBe(false);
      tick(b, 1.5, run({ waterOpen: false }));
      expect(b.alpha).toBe(1);
    }
  });
});
