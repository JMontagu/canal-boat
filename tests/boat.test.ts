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
    reachDist: 40,
    speed: 4,
    delay: 3,
    dockDist: 20,
    exitDist: 40,
    ...over,
  });
  const tick = (b: Boat, seconds: number, ctx: BoatContext, dt = 0.05): void => {
    for (let t = 0; t < seconds; t += dt) b.update(dt, ctx);
  };

  it('boat-and-completion AC-3: keeps its steady speed past the quay without stopping', () => {
    const b = new Boat();
    const steps: number[] = [];
    while (b.s < 30) {
      const was = b.s;
      b.update(0.05, run());
      expect(b.arrived).toBe(b.s >= 20 - 1e-6);
      steps.push(b.s - was);
    }
    for (const d of steps) expect(d).toBeCloseTo(0.2);
  });

  it('boat-and-completion AC-3: has faded out before its bow reaches the map edge', () => {
    const b = new Boat();
    let sawFade = false;
    for (let i = 0; i < 600 && b.phase !== 'gone'; i++) {
      b.update(0.05, run());
      if (b.alpha > 0.05 && b.alpha < 0.95) sawFade = true;
    }
    expect(sawFade).toBe(true);
    expect(b.phase).toBe('gone');
    expect(b.alpha).toBe(0);
    expect(b.s).toBeLessThan(40);
    expect(b.s).toBeGreaterThan(39);
    const s = b.s;
    tick(b, 2, run());
    expect(b.s).toBe(s);
    expect(b.alpha).toBe(0);
    expect(b.arrived).toBe(true);
  });

  it('boat-and-completion AC-3: never passes the dock when the canal is not joined to it', () => {
    const b = new Boat();
    tick(b, 20, run({ dockDist: undefined, exitDist: undefined, reachDist: 19 }));
    expect(b.phase).toBe('sailing');
    expect(b.arrived).toBe(false);
    expect(b.s).toBeCloseTo(19);
    expect(b.alpha).toBe(1);
  });

  it('boat-and-completion AC-3: never passes the dock when the water stops short of it', () => {
    const b = new Boat();
    tick(b, 20, run({ reachDist: 12 }));
    expect(b.s).toBeCloseTo(12);
    expect(b.arrived).toBe(false);
  });

  it('does not sail past the water front on the way out', () => {
    const b = new Boat();
    tick(b, 8, run({ frontDist: 26 }));
    expect(b.s).toBeCloseTo(23);
  });

  it('boat-and-completion AC-6: returns to the lock when the lock closes, from any stage', () => {
    for (const stage of [2, 5, 7, 12]) {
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
