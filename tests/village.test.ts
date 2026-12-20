import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateMap, LOCK_LEVEL } from '../src/core/mapgen';
import { getMaterials } from '../src/view/materials';
import {
  buildChurch,
  buildHouse,
  buildTree,
  createVillage,
  gableRoof,
  STOREY,
} from '../src/view/village';

const map = generateMap(7, 65);
const v = map.village;
const box = (o: THREE.Object3D): THREE.Box3 => {
  o.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(o);
};
/** How far from (x, z) any vertex of the object reaches, measured on the ground. */
const reach = (o: THREE.Object3D, x: number, z: number): number => {
  o.updateMatrixWorld(true);
  let max = 0;
  const v = new THREE.Vector3();
  o.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const pos = c.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(c.matrixWorld);
      max = Math.max(max, Math.hypot(v.x - x, v.z - z));
    }
  });
  return max;
};
const meshesWith = (o: THREE.Object3D, mat: THREE.Material): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  o.traverse((c) => {
    if (c instanceof THREE.Mesh && c.material === mat) out.push(c);
  });
  return out;
};

describe('houses', () => {
  const house = v.houses.find((h) => h.kind === 'house');
  const inn = v.houses.find((h) => h.kind === 'inn');
  const cottage = v.houses.find((h) => h.kind === 'cottage');
  if (!house || !inn || !cottage) throw new Error('village is missing a building');

  it('stand on the ground at the house position, on the flat village level', () => {
    for (const h of [house, inn, cottage]) {
      const g = buildHouse(h, LOCK_LEVEL);
      expect(g.position.x).toBeCloseTo(h.x);
      expect(g.position.z).toBeCloseTo(h.z);
      expect(g.position.y).toBe(LOCK_LEVEL);
      expect(g.rotation.y).toBeCloseTo(h.yaw);
      // The stone plinth is sunk a little into the ground so it hides any unevenness.
      expect(box(g).min.y).toBeGreaterThanOrEqual(LOCK_LEVEL - 0.15);
    }
  });

  it('fit inside the circle the canal keeps clear of', () => {
    for (const h of v.houses.filter((x) => x.kind !== 'church')) {
      expect(reach(buildHouse(h, LOCK_LEVEL), h.x, h.z)).toBeLessThan(h.radius + 1.0);
    }
  });

  it('have a pitched roof, a brick chimney, a door and windows', () => {
    const m = getMaterials();
    const g = buildHouse(house, LOCK_LEVEL);
    const b = box(g);
    expect(b.max.y - LOCK_LEVEL).toBeGreaterThan(STOREY * 1.5);
    expect(meshesWith(g, m.brick).length).toBeGreaterThanOrEqual(1);
    expect(meshesWith(g, m.glass).length).toBeGreaterThanOrEqual(2);
    expect(meshesWith(g, m.plaster).length).toBeGreaterThanOrEqual(2);
    const roofs = [...meshesWith(g, m.tile), ...meshesWith(g, m.thatch)];
    expect(roofs.length).toBe(1);
    expect(meshesWith(g, m.darkTimber).length).toBeGreaterThan(3);
  });

  it('give the inn two storeys and a hanging sign, and the cottage one low storey', () => {
    const tall = box(buildHouse(inn, LOCK_LEVEL)).max.y - LOCK_LEVEL;
    const low = box(buildHouse(cottage, LOCK_LEVEL)).max.y - LOCK_LEVEL;
    expect(tall).toBeGreaterThan(low);
    const sign = meshesWith(buildHouse(inn, LOCK_LEVEL), getMaterials().iron);
    expect(sign.length).toBeGreaterThanOrEqual(1);
    expect(meshesWith(buildHouse(house, LOCK_LEVEL), getMaterials().iron)).toHaveLength(0);
  });

  it('are built the same way every time for the same seed, and differ between houses', () => {
    const a = buildHouse(house, LOCK_LEVEL);
    const b = buildHouse(house, LOCK_LEVEL);
    expect(a.children.length).toBe(b.children.length);
    expect(a.children.map((c) => c.position.toArray())).toEqual(
      b.children.map((c) => c.position.toArray()),
    );
    const sizes = new Set(
      v.houses.filter((h) => h.kind === 'house').map((h) => Math.round(h.w * 10)),
    );
    expect(sizes.size).toBeGreaterThan(1);
  });

  it('thatch some roofs and tile others across the village', () => {
    const m = getMaterials();
    let thatch = 0;
    let tile = 0;
    for (let seed = 1; seed <= 10; seed++) {
      for (const h of generateMap(seed, 65).village.houses.filter((x) => x.kind !== 'church')) {
        const g = buildHouse(h, LOCK_LEVEL);
        thatch += meshesWith(g, m.thatch).length;
        tile += meshesWith(g, m.tile).length;
      }
    }
    expect(thatch).toBeGreaterThan(5);
    expect(tile).toBeGreaterThan(5);
  });
});

describe('gableRoof', () => {
  const m = getMaterials();
  const roof = gableRoof(5, 4, 2, m.tile, m.plaster);
  const slopes = (roof.children[0] as THREE.Mesh).geometry;
  const gables = (roof.children[1] as THREE.Mesh).geometry;

  it('slopes face up and out, and the gable ends face sideways', () => {
    const n = slopes.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.3);
    const g = gables.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < g.count; i++) {
      expect(Math.abs(g.getX(i))).toBeCloseTo(1);
      expect(Math.abs(g.getY(i))).toBeLessThan(1e-6);
    }
  });

  it('rises to the ridge along the middle, over the walls with a small overhang', () => {
    const b = new THREE.Box3().setFromObject(roof);
    expect(b.max.y).toBeCloseTo(2);
    expect(b.min.y).toBeCloseTo(0);
    expect(b.max.x - b.min.x).toBeCloseTo(5.5);
    expect(b.max.z - b.min.z).toBeCloseTo(4.6);
  });

  it('has finite texture coordinates', () => {
    for (const geo of [slopes, gables]) {
      for (const x of (geo.getAttribute('uv') as THREE.BufferAttribute).array)
        expect(Number.isFinite(x)).toBe(true);
    }
  });
});

describe('church, trees and the village as a whole', () => {
  const church = v.houses.find((h) => h.kind === 'church');
  if (!church) throw new Error('no church');

  it('has a stone church with a tower taller than the nave', () => {
    const g = buildChurch(church, LOCK_LEVEL);
    const m = getMaterials();
    expect(meshesWith(g, m.stone).length).toBeGreaterThanOrEqual(2);
    expect(meshesWith(g, m.tile).length).toBeGreaterThanOrEqual(2);
    expect(box(g).max.y - LOCK_LEVEL).toBeGreaterThan(6);
    expect(reach(g, church.x, church.z)).toBeLessThan(church.radius + 0.8);
  });

  it('plants trees on the ground at their heights', () => {
    const t = buildTree(10, 4.2, -3, 9);
    expect(t.position.toArray()).toEqual([10, 4.2, -3]);
    expect(box(t).max.y).toBeGreaterThan(4.2 + 2.5);
  });

  it('builds every building, the well and the path round the green', () => {
    const g = createVillage(v, map.hm);
    expect(g.children.length).toBe(v.houses.length + 1 + 1);
    const b = box(g);
    expect(b.min.y).toBeGreaterThan(LOCK_LEVEL - 4);
    const well = g.children[v.houses.length] as THREE.Group;
    expect(well.position.x).toBeCloseTo(v.well.x);
    expect(well.position.z).toBeCloseTo(v.well.z);
  });

  it('builds for many seeds with no invalid geometry', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const m = generateMap(seed, 65);
      const g = createVillage(m.village, m.hm);
      g.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g);
      for (const x of [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]) {
        expect(Number.isFinite(x)).toBe(true);
      }
    }
  });
});
