import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/core/config';
import {
  bedAt,
  canalSlopes,
  EARTH_SHAPE,
  edgeOf,
  rampAlong,
  rampSlopes,
  shapeGround,
  uncovered,
  type PoundShape,
} from '../src/core/earthworks';
import { Heightmap, type Pt } from '../src/core/heightmap';

const LEVEL = 6;
const s: PoundShape = { level: LEVEL, canal: DEFAULT_CONFIG.canal, earth: EARTH_SHAPE };
const edge = edgeOf(s.canal);
const crest = edge + EARTH_SHAPE.topWidth;

/** Land at `rise(x, z)` over the water, 64 units square. */
function land(rise: (x: number, z: number) => number): Heightmap {
  const flat = new Heightmap(129, 0.5);
  const h = new Float32Array(129 * 129);
  for (let iz = 0; iz < 129; iz++)
    for (let ix = 0; ix < 129; ix++)
      h[flat.index(ix, iz)] = LEVEL + rise(flat.worldOf(ix), flat.worldOf(iz));
  return new Heightmap(129, 0.5, h);
}

/** A straight canal along x, from -20 to 20. */
const line: Pt[] = Array.from({ length: 81 }, (_, i) => ({ x: -20 + i * 0.5, z: 0 }));

describe('the shape of a pound', () => {
  it('pounds AC-2: lays the bed a fixed depth below the water, whatever the land within limits', () => {
    for (const rise of [-1.5, -0.4, 0, 0.7, 1.5])
      expect(bedAt(LEVEL + rise, s)).toBeCloseTo(LEVEL - s.canal.depth);
  });

  it('pounds AC-7: climbs with land too high to cut, with no step where it starts', () => {
    expect(bedAt(LEVEL + 1.501, s) - bedAt(LEVEL + 1.499, s)).toBeLessThan(0.002);
    expect(bedAt(LEVEL + 4, s)).toBeCloseTo(LEVEL + 4 - EARTH_SHAPE.maxCutting - s.canal.depth);
  });

  it('pounds AC-4: embanks low land, level on top and sloping down to the land', () => {
    const hm = land(() => -1);
    shapeGround(hm, line, [], s);
    expect(hm.surfaceAt(0, 0)).toBeCloseTo(LEVEL - s.canal.depth);
    for (const side of [1, -1]) {
      expect(hm.surfaceAt(0, side * 3)).toBeCloseTo(LEVEL);
      expect(hm.surfaceAt(0, side * 3.5)).toBeCloseTo(LEVEL);
      expect(hm.surfaceAt(0, side * 5)).toBeCloseTo(LEVEL - (5 - crest) / EARTH_SHAPE.sideRun, 2);
      expect(hm.surfaceAt(0, side * (crest + EARTH_SHAPE.sideRun + 0.5))).toBe(LEVEL - 1);
    }
  });

  it('pounds AC-4: leaves level land beside the channel as it was', () => {
    const hm = land(() => 0);
    shapeGround(hm, line, [], s);
    for (let i = 0; i < hm.surface.length; i++)
      expect(hm.surface[i]).toBeLessThanOrEqual(hm.original[i] as number);
    expect(hm.surfaceAt(0, edge + 0.5)).toBe(LEVEL);
  });

  it('pounds AC-6: cuts through high land, its banks running on up to it', () => {
    const hm = land(() => 1);
    shapeGround(hm, line, [], s);
    expect(hm.surfaceAt(0, 0)).toBeCloseTo(LEVEL - s.canal.depth);
    expect(hm.surfaceAt(0, 3.5)).toBeCloseTo(LEVEL + (3.5 - edge) / s.canal.bankRun, 1);
    expect(hm.surfaceAt(0, 5)).toBe(LEVEL + 1);
  });

  it('leaves a dip that stands apart from the canal alone', () => {
    const hm = land((_, z) => (z > 5 && z < 7 ? -1.4 : 0));
    shapeGround(hm, line, [], s);
    expect(hm.surfaceAt(0, 6)).toBeCloseTo(LEVEL - 1.4);
  });

  it('gives the same ground whichever way round the canal is worked', () => {
    const rise = (x: number, z: number): number => 1.2 * Math.sin(x * 0.2) + 0.02 * z;
    const [a, b] = [land(rise), land(rise)];
    shapeGround(a, line, [], s);
    shapeGround(b, [...line].reverse(), [], s);
    expect(b.surface).toEqual(a.surface);
  });

  it('pounds AC-8: leaves the ground it is told to keep untouched', () => {
    const hm = land(() => -1);
    shapeGround(hm, line, [], s, (p) => p.z > 4.2);
    expect(hm.surfaceAt(0, 3.5)).toBeCloseTo(LEVEL);
    expect(hm.surfaceAt(0, 4.75)).toBe(LEVEL - 1);
  });
});

describe('the slopes the survey draws', () => {
  it('pounds AC-9: finds one down each side of an embankment, from its top to where it lands', () => {
    const slopes = canalSlopes(
      land(() => -1),
      line,
      s,
    );
    expect(slopes).toHaveLength(line.length * 2);
    for (const q of slopes) {
      expect(q.kind).toBe('embankment');
      expect(Math.abs(q.top.z)).toBeCloseTo(crest);
      expect(Math.abs(Math.abs(q.foot.z) - (crest + EARTH_SHAPE.sideRun))).toBeLessThan(0.11);
    }
  });

  it('pounds AC-9: finds the same in a cutting, too deep to cut level or not', () => {
    const width = (rise: number): number => {
      const q = canalSlopes(
        land(() => rise),
        line,
        s,
      );
      expect(q).toHaveLength(line.length * 2);
      expect(q.every((x) => x.kind === 'cutting')).toBe(true);
      return Math.abs((q[0]?.top.z ?? 0) - (q[0]?.foot.z ?? 0));
    };
    expect(width(5)).toBeCloseTo(width(1.5), 1);
  });

  it('finds none on level land, and only the low side of a side slope', () => {
    expect(
      canalSlopes(
        land(() => 0),
        line,
        s,
      ),
    ).toHaveLength(0);
    const side = canalSlopes(
      land((_, z) => -0.1 * Math.max(0, z)),
      line,
      s,
    );
    expect(side.length).toBeGreaterThan(0);
    expect(side.every((q) => q.top.z > 0)).toBe(true);
  });

  it('draws none under a ramp or a bridge', () => {
    const hm = land(() => -1);
    const all = canalSlopes(hm, line, s);
    const ramp = rampAlong(
      hm,
      Array.from({ length: 30 }, (_, i) => ({ x: 0, z: 4 + i * 0.5 })),
      LEVEL,
      1 / 6,
      1.2,
    );
    const left = uncovered(all, hm, ramp, [(p) => Math.abs(p.x + 10) < 1.6], s.earth);
    expect(left.length).toBeLessThan(all.length);
    expect(left.some((q) => q.top.z > 0 && Math.abs(q.top.x) < 1)).toBe(false);
    expect(left.some((q) => Math.abs(q.top.x + 10) < 1)).toBe(false);
    expect(left.some((q) => q.top.z < 0 && Math.abs(q.top.x) < 1)).toBe(true);
  });
});

describe('an earth ramp', () => {
  const hm = land(() => -1);
  const path = Array.from({ length: 40 }, (_, i) => ({ x: 0, z: 5.4 + i * 0.5 }));
  const ramp = rampAlong(hm, path, LEVEL, 1 / 6, 1.2);

  it('pounds AC-15: comes down at the path’s gradient until it meets the land, with no step', () => {
    expect(ramp[0]?.top).toBe(LEVEL);
    for (let i = 1; i < ramp.length; i++)
      expect((ramp[i - 1]?.top ?? 0) - (ramp[i]?.top ?? 0)).toBeCloseTo(0.5 / 6);
    expect((ramp.at(-1)?.top ?? 0) - (LEVEL - 1)).toBeLessThan(0.5 / 6 + 1e-6);
  });

  it('slopes down either side like an embankment', () => {
    const slopes = rampSlopes(hm, ramp, line, s);
    expect(slopes.length).toBeGreaterThan(ramp.length);
    for (const q of slopes) expect(q.topY).toBeGreaterThan(q.footY);
  });
});
