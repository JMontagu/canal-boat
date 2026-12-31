import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Heightmap, type Pt } from '../src/core/heightmap';
import type { WornLine } from '../src/core/pathStretches';
import { PathWear, pathWear } from '../src/core/pathWear';
import { TerrainMesh } from '../src/view/terrainMesh';

const WIDTH = 1.3;

/** The same wear worked out the plain way: every grid point against every piece of every line. */
function plainly(hm: Heightmap, lines: readonly WornLine[], width: number): Float32Array {
  const out = new Float32Array(hm.n * hm.n * 2);
  for (const { points, strength } of lines)
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1] as Pt, points[i] as Pt];
      const ab = { x: b.x - a.x, z: b.z - a.z };
      const len2 = ab.x * ab.x + ab.z * ab.z || 1;
      for (let k = 0; k < hm.n * hm.n; k++) {
        const x = hm.worldOf(k % hm.n);
        const z = hm.worldOf(Math.floor(k / hm.n));
        const t = Math.max(0, Math.min(1, ((x - a.x) * ab.x + (z - a.z) * ab.z) / len2));
        const d = Math.hypot(x - (a.x + ab.x * t), z - (a.z + ab.z * t));
        const w = 1 - Math.min(1, Math.max(0, (d - width / 2 + 0.3) / 0.9));
        if (w * strength > (out[k * 2] as number) * (out[k * 2 + 1] as number))
          out.set([w, strength], k * 2);
      }
    }
  return out;
}

const LINES: WornLine[] = [
  {
    points: [
      { x: -9, z: -7.3 },
      { x: -2.2, z: 1.1 },
      { x: 3.7, z: 1.4 },
      { x: 9.5, z: 8 },
    ],
    strength: 1,
  },
  {
    points: [
      { x: -8, z: 6 },
      { x: 7.1, z: -5.9 },
    ],
    strength: 0.4,
    left: true,
  },
];

describe('The wear of the village path', () => {
  it('look-and-feel AC-26: leaves out far ground without changing any of the paint', () => {
    const hm = new Heightmap(49, 0.5);
    const wear = pathWear(hm, LINES, WIDTH);
    expect(wear.some((v) => v > 0)).toBe(true);
    expect(wear).toEqual(plainly(hm, LINES, WIDTH));
  });

  it('look-and-feel AC-25, AC-26: worn again only where the lines change, is the same', () => {
    const hm = new Heightmap(49, 0.5);
    const kept = new PathWear(hm);
    const before = new Float32Array(kept.pairs);
    const [path, scar] = LINES as [WornLine, WornLine];
    const tip = (n: number): WornLine => ({
      points: [path.points[1] as Pt, { x: -2 + n, z: 5 - n }],
      strength: 1,
    });
    const steps: WornLine[][] = [
      LINES,
      [path, scar, tip(1)],
      [path, scar, tip(2)],
      [path, { ...scar, strength: 0.7 }, tip(2)],
      [scar, path],
      [path],
      [],
      LINES,
    ];
    for (const [i, lines] of steps.entries()) {
      // Earth heaped on the scar hides it, though no line has changed.
      if (i === 2) {
        const heap = hm.index(24, 24);
        hm.surface[heap] = 1;
        hm.markIndexDirty(heap);
      }
      const looked = new Set(kept.set(lines, WIDTH));
      expect(kept.pairs).toEqual(pathWear(hm, lines, WIDTH));
      kept.pairs.forEach((v, k) => {
        if (v !== before[k]) expect(looked.has(k >> 1)).toBe(true);
      });
      before.set(kept.pairs);
    }
    // Nothing has changed, so nowhere is worn again.
    expect(kept.set(LINES, WIDTH)).toEqual([]);
  });

  it('look-and-feel AC-25, AC-26: sends the graphics chip only the ground that changed', () => {
    const hm = new Heightmap(49, 0.5);
    const mesh = new TerrainMesh(hm);
    const wear = mesh.mesh.geometry.getAttribute('aPath') as THREE.BufferAttribute;
    /** What the graphics chip holds, kept as the renderer keeps it. */
    const sent = new Float32Array(wear.array);
    const send = (): number => {
      let count = 0;
      for (const r of wear.updateRanges) {
        sent.set((wear.array as Float32Array).subarray(r.start, r.start + r.count), r.start);
        count += r.count;
      }
      wear.clearUpdateRanges();
      return count;
    };
    mesh.setPath(LINES.slice(0, 1), WIDTH);
    send();
    const version = wear.version;
    mesh.setPath(LINES.slice(0, 1), WIDTH);
    expect(wear.version).toBe(version);
    // Two changes between two drawn frames: both are sent.
    const spur = (z: number): WornLine => ({
      points: [
        { x: -1, z },
        { x: 1, z },
      ],
      strength: 1,
    });
    mesh.setPath([...LINES.slice(0, 1), spur(8)], WIDTH);
    mesh.setPath([...LINES.slice(0, 1), spur(-8)], WIDTH);
    expect(send()).toBeLessThan(wear.array.length);
    expect(sent).toEqual(pathWear(hm, [...LINES.slice(0, 1), spur(-8)], WIDTH));
  });
});
