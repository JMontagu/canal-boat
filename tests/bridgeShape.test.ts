import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBridgeModel } from '../src/view/bridgeModel';
import { courseStones } from '../src/view/bridgeParts';
import {
  bridgeMaterial,
  bridgeShape,
  groundShare,
  laneAt,
  pinchAt,
  RING,
  soffitAt,
} from '../src/core/bridgeShape';
import { DEFAULT_CONFIG } from '../src/core/config';
import { edgeOf } from '../src/core/earthworks';

const { towpath: tow, canal, bridge: settings } = DEFAULT_CONFIG;
const edge = edgeOf(canal);

/** The lane on a fine step over the bridge and its ramps, down to the land. */
function profile(shape: ReturnType<typeof bridgeShape>, to = 10): number[] {
  const out: number[] = [];
  for (let u = shape.crown - to; u <= shape.crown + to; u += 0.05) out.push(laneAt(shape, u));
  return out;
}

const steepest = (ys: number[]): number =>
  Math.max(...ys.slice(1).map((y, i) => Math.abs(y - (ys[i] as number)) / 0.05));

describe('the humpback bridge’s shape', () => {
  it('bridges AC-16: on level land it is about 9 of masonry, 17 with its ramps, 2.7 high', () => {
    const s = bridgeShape(settings, tow);
    expect(s.ends[0].reach + s.ends[1].reach).toBeLessThanOrEqual(9.5);
    let lo = s.crown;
    let hi = s.crown;
    while (laneAt(s, lo) > 0) lo -= 0.01;
    while (laneAt(s, hi) > 0) hi += 0.01;
    expect(hi - lo).toBeLessThanOrEqual(17.5);
    expect(s.top).toBeLessThanOrEqual(2.8);
  });

  it('bridges AC-1: the arch is the same on level land, embankments and cuttings', () => {
    const level = bridgeShape(settings, tow);
    const cutting = bridgeShape(settings, tow, { land: [1.5, 1.5], reach: [6, 6.3] });
    const embanked = bridgeShape(settings, tow, { land: [-1, -1] });
    for (const s of [cutting, embanked]) {
      expect([s.half, s.springing, s.radius, s.crown]).toEqual([
        level.half,
        level.springing,
        level.radius,
        level.crown,
      ]);
    }
  });

  it('bridges AC-2: the lane climbs to one crown and down, no steeper than the grade', () => {
    for (const land of [
      [0, 0],
      [1.5, 1.5],
      [1.5, 0],
    ] as Array<[number, number]>) {
      const ys = profile(bridgeShape(settings, tow, { land, reach: [6, 6] }));
      const peak = ys.indexOf(Math.max(...ys));
      ys.forEach((y, i) => {
        if (i > 0 && i <= peak) expect(y).toBeGreaterThanOrEqual(ys[i - 1] as number);
        if (i > peak) expect(y).toBeLessThanOrEqual(ys[i - 1] as number);
      });
      expect(steepest(ys)).toBeLessThanOrEqual(settings.grade + 1e-9);
    }
  });

  it('bridges AC-2: the lane climbs on to an end whose land is higher than the crown', () => {
    const s = bridgeShape(settings, tow, { land: [0, 4], reach: [4.5, 7] });
    expect(laneAt(s, s.crown + 7)).toBeCloseTo(4);
    expect(laneAt(s, s.crown)).toBeCloseTo(s.top);
  });

  it('bridges AC-4: there is headroom over the towpath, and the lane is over the arch', () => {
    const s = bridgeShape(settings, tow);
    const far = s.channel / 2 + s.towpath;
    for (let u = s.channel / 2; u <= far; u += 0.05)
      expect(soffitAt(s, u) - tow.height).toBeGreaterThanOrEqual(settings.headroom - 1e-9);
    for (let u = s.crown - s.half; u <= s.crown + s.half; u += 0.05)
      expect(laneAt(s, u) - soffitAt(s, u)).toBeGreaterThan(0.15);
    // The ring's stones stay under the lane, well enough that they never flicker through it.
    for (let a = -Math.asin(s.half / s.radius); a <= Math.asin(s.half / s.radius); a += 0.01) {
      const r = s.radius + RING;
      const u = s.crown + r * Math.sin(a);
      expect(laneAt(s, u) - (s.centre + r * Math.cos(a))).toBeGreaterThan(0.025);
    }
  });

  it('bridges AC-3: the channel eases from the canal’s width to the bridge hole with no step', () => {
    const s = bridgeShape(settings, tow);
    const at = (z: number) => pinchAt(s, z, edge, tow);
    expect(at(0).near - at(0).offside).toBeCloseTo(settings.channel);
    expect(at(20).near - at(20).offside).toBeCloseTo(edge * 2);
    for (let z = -8; z < 8; z += 0.05)
      expect(Math.abs(at(z + 0.05).near - at(z).near)).toBeLessThan(0.05);
  });

  it('bridges AC-6: a course is short stones, their joints staggered from the next', () => {
    const joints = (odd: boolean): number[] =>
      courseStones(3.26, odd)
        .slice(1)
        .map(([z, long]) => z - long / 2);
    for (const odd of [false, true])
      for (const [, long] of courseStones(3.26, odd)) expect(long).toBeLessThanOrEqual(0.7);
    for (const a of joints(false))
      for (const b of joints(true)) expect(Math.abs(a - b)).toBeGreaterThan(0.2);
  });

  it('bridges AC-6: the frame is gone at the end, and the banks draw in last', () => {
    const model = createBridgeModel(bridgeShape(settings, tow), DEFAULT_CONFIG, 'brick');
    const [, pinch, frame, , upper] = model.group.children;
    const shown = () => upper!.children.filter((c) => c.visible).length;
    model.pose(0.6);
    expect([pinch!.visible, frame!.visible, shown()]).toEqual([false, true, 0]);
    let before = 0;
    for (let t = 2 / 3; t <= 1; t += 0.01) {
      model.pose(t);
      expect(shown()).toBeGreaterThanOrEqual(before);
      before = shown();
    }
    model.pose(1);
    expect([pinch!.visible, frame!.visible]).toEqual([false, false]);
    expect(pinch!.position.y).toBeCloseTo(0);
    // Finished, the pieces give way to one mesh a material.
    const done = model.group.children[5]!;
    expect([done.visible, upper!.visible]).toEqual([true, false]);
    const used = done.children.map((c) => ((c as THREE.Mesh).material as THREE.Material).uuid);
    expect(done.children.length).toBeLessThan(16); // one a material, not one a piece
    expect(new Set(used).size).toBeGreaterThanOrEqual(used.length - 2);
    model.pose(0.6);
    expect([done.visible, upper!.visible]).toEqual([false, true]);
    model.pose(1);
    expect(groundShare(2 / 3)).toBe(0);
    expect(groundShare(1)).toBeCloseTo(1);
  });

  for (const material of ['brick', 'stone'] as const) {
    it(`bridges AC-6: the three beats come in order, the ring from both sides, ${material}`, () => {
      const shape = bridgeShape(settings, tow);
      const model = createBridgeModel(shape, DEFAULT_CONFIG, material);
      const [base, , frame, ring, upper] = model.group.children;
      // The ring's stones, without the mortar bed behind them, by the side of the crown they are on.
      const stones = ring!.children.slice(0, -1);
      const side = stones.map((o) => {
        const x = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x;
        return Math.abs(x - shape.crown) < 1e-3 ? 0 : Math.sign(x - shape.crown);
      });
      const key = side.indexOf(0);
      expect(side.filter((k) => k === 0)).toHaveLength(1);
      const laid = (k: number) => stones.filter((o, i) => o.visible && side[i] === k).length;
      const walls = () => upper!.children.filter((c) => c.visible).length;
      let before = 0;
      for (let t = 0.005; t < 1; t += 0.005) {
        model.pose(t);
        const all = stones.filter((o) => o.visible).length;
        // Evenly from both sides, never losing a stone, and none before the frame stands.
        expect(laid(-1)).toBe(laid(1));
        expect(all).toBeGreaterThanOrEqual(before);
        before = all;
        if (t <= 1 / 3) expect([base!.visible, all, walls()]).toEqual([true, 0, 0]);
        if (stones[key]!.visible) expect(all).toBe(stones.length);
        else {
          expect([frame!.visible, walls()]).toEqual([true, 0]);
          expect(t).toBeLessThan(2 / 3 + 0.005);
        }
      }
      model.pose(1);
      expect(frame!.visible).toBe(false);
      model.dispose();
    });
  }

  it('bridges AC-15: a seed keeps one material, and seeds 1 to 12 include both', () => {
    const of = (share: number) =>
      Array.from({ length: 12 }, (_, i) => bridgeMaterial(i + 1, share));
    expect(of(settings.brickShare)).toEqual(of(settings.brickShare));
    expect(new Set(of(settings.brickShare))).toEqual(new Set(['brick', 'stone']));
    expect(new Set(of(0))).toEqual(new Set(['stone']));
    expect(new Set(of(1))).toEqual(new Set(['brick']));
  });
});
