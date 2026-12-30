import { describe, expect, it } from 'vitest';
import {
  boatStopDistance,
  cellDepth,
  computeReach,
  waterProfile,
  WaterPlayback,
} from '../src/core/water';

const H = 6;
const T = 0.05;

describe('computeReach', () => {
  it('fills a level canal completely', () => {
    expect(computeReach([5, 5, 5, 5], H, T)).toBe(4);
  });

  it('fills a canal that only falls', () => {
    expect(computeReach([5, 4.5, 4, 3, 2], H, T)).toBe(5);
  });

  it('stops at the first cell whose bed reaches the lock level', () => {
    expect(computeReach([5, 5.5, 6, 5, 5], H, T)).toBe(2);
  });

  it('stops when the bed is just inside the dryness threshold', () => {
    expect(computeReach([5, 5.97], H, T)).toBe(1);
    expect(computeReach([5, 5.9], H, T)).toBe(2);
  });

  it('keeps everything beyond a crest dry even if the canal drops again', () => {
    expect(computeReach([5, 7, 3, 3], H, T)).toBe(1);
  });

  it('handles an empty canal', () => {
    expect(computeReach([], H, T)).toBe(0);
  });
});

describe('cellDepth', () => {
  it('is the water over the bed, shallower where the bed is near the level', () => {
    expect(cellDepth(H, 5, T)).toBe(1);
    expect(cellDepth(H, 5.5, T)).toBeCloseTo(0.5);
  });

  it('is zero when dry', () => {
    expect(cellDepth(H, 6, T)).toBe(0);
    expect(cellDepth(H, 7, T)).toBe(0);
  });
});

describe('waterProfile', () => {
  const bed = [5, 5, 5, 5, 5, 5, 5, 5];
  it('has no water before the front starts', () => {
    expect(Array.from(waterProfile(bed, H, 1, T, 8, 0, 1).depth).every((d) => d === 0)).toBe(true);
  });

  it('pounds AC-1: fades the front in at the water’s own level, and leaves cells past it dry', () => {
    const p = waterProfile(bed, H, 1, T, 8, 6, 1);
    expect(p.level).toBe(H);
    expect(p.shown[0]).toBe(1);
    expect(p.shown[2] as number).toBeGreaterThan(p.shown[3] as number);
    expect(p.depth[2]).toBe(p.depth[3]);
    expect(p.depth[7]).toBe(0);
  });

  it('never draws water beyond the reach', () => {
    const p = waterProfile(bed, H, 1, T, 3, 8, 1);
    expect(p.depth[3]).toBe(0);
    expect(p.depth[2]).toBe(1);
  });

  it('pounds AC-1: sinks as one level as it drains, leaving the shallows first', () => {
    const p = waterProfile([5, 5.6, 5.2], H, 1, T, 3, 8, 0.5);
    expect(p.level).toBeCloseTo(5.5);
    expect(p.depth[0]).toBeCloseTo(0.5);
    expect(p.depth[1]).toBe(0);
    expect(p.depth[2]).toBeCloseTo(0.3);
  });
});

describe('WaterPlayback', () => {
  it('starts closed and does not block editing', () => {
    const w = new WaterPlayback();
    expect(w.state).toBe('closed');
    expect(w.blocksEditing).toBe(false);
  });

  it('fills at the front speed, then holds full', () => {
    const w = new WaterPlayback();
    w.open(10);
    expect(w.blocksEditing).toBe(true);
    w.update(1, 4, 4);
    expect(w.fill).toBeCloseTo(4);
    expect(w.state).toBe('filling');
    w.update(10, 4, 4);
    expect(w.fill).toBe(15);
    expect(w.state).toBe('full');
  });

  it('drains over the drain time and then unblocks editing', () => {
    const w = new WaterPlayback();
    w.open(5);
    w.update(5, 4, 4);
    expect(w.close()).toBe(true);
    expect(w.blocksEditing).toBe(true);
    w.update(2, 4, 4);
    expect(w.drainLevel).toBeCloseTo(0.5);
    w.update(2.1, 4, 4);
    expect(w.state).toBe('closed');
    expect(w.fill).toBe(0);
    expect(w.blocksEditing).toBe(false);
  });

  it('cannot close when already closed or reopen while draining', () => {
    const w = new WaterPlayback();
    expect(w.close()).toBe(false);
    w.open(3);
    w.close();
    expect(w.open(3)).toBe(false);
  });

  it('can close part-way through filling', () => {
    const w = new WaterPlayback();
    w.open(20);
    w.update(1, 4, 4);
    expect(w.close()).toBe(true);
    expect(w.state).toBe('draining');
  });
});

describe('boatStopDistance', () => {
  // Bed rises from 5 (depth 1) up to the lock level 6 at index 8, so water stops at index 8.
  const bed = [5, 5, 5, 5, 5.2, 5.4, 5.6, 5.8, 6, 6.2];
  const dist = bed.map((_, i) => 3 + i * 0.5);

  it('boat-and-completion AC-2: stops the clearance short of the end of a fully wet canal', () => {
    expect(boatStopDistance([5, 5, 5], [3, 3.5, 4], H, 1, T, 3, 0.6, 0.2)).toBeCloseTo(3.8);
  });

  it('stops short, with the bow at the last deep-enough sample, when the water is stopped', () => {
    const wet = computeReach(bed, H, T);
    expect(wet).toBe(8);
    // Depth at index 5 is 0.6 and at index 6 is 0.4, so 5 is the last that is deep enough. The bow clearance comes off that.
    expect(boatStopDistance(bed, dist, H, 1, T, wet, 0.55, 1.8)).toBeCloseTo(
      (dist[5] as number) - 1.8,
    );
  });

  it('stops further back when deep water is required', () => {
    const wet = computeReach(bed, H, T);
    const shallow = boatStopDistance(bed, dist, H, 1, T, wet, 0.3, 1.8);
    const deep = boatStopDistance(bed, dist, H, 1, T, wet, 0.9, 1.8);
    expect(deep).toBeLessThan(shallow);
  });

  it('never goes below zero, and stays in the lock if the canal is never deep enough', () => {
    expect(boatStopDistance(bed, dist, H, 1, T, 3, 0.6, 50)).toBe(0);
    expect(boatStopDistance([5.9, 5.9, 6], [3, 3.5, 4], H, 1, T, 2, 0.6, 1)).toBe(0);
    expect(boatStopDistance(bed, dist, H, 1, T, 0, 0.6, 1.8)).toBe(0);
  });
});
