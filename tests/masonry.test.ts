import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LockStructure } from '../src/view/structures';
import { BRIDGE, createArchBridge, createQuay, createStoneBanks } from '../src/view/masonry';
import { getMaterials, stoneTexture, timberTexture } from '../src/view/materials';
import { generateMap } from '../src/core/mapgen';
import { World } from '../src/view/world';
import { frame, makeGame } from './helpers';

const style = { halfWidth: 1.5, level: 6, depth: 1 };
const line = Array.from({ length: 21 }, (_, i) => ({ x: i * 0.5, z: 0 }));

function boundsOf(obj: THREE.Object3D): THREE.Box3 {
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

describe('materials', () => {
  it('make no textures where there is no DOM, but still build every material', () => {
    expect(stoneTexture()).toBeNull();
    expect(timberTexture()).toBeNull();
    const m = getMaterials();
    for (const k of ['bank', 'stone', 'timber', 'darkTimber', 'iron', 'lamp'] as const)
      expect(m[k]).toBeDefined();
    expect(getMaterials()).toBe(m);
  });
});

describe('createStoneBanks', () => {
  it('builds a wall down each side of the canal, from the bed up to a coping at ground level', () => {
    const mesh = createStoneBanks(line, style);
    const box = boundsOf(mesh);
    expect(box.min.y).toBeCloseTo(5);
    expect(box.max.y).toBeCloseTo(6.2);
    // Walls sit just outside the bed edge, coping reaches 0.8 further.
    expect(box.min.z).toBeCloseTo(-(1.5 + 0.2 + 0.8));
    expect(box.max.z).toBeCloseTo(1.5 + 0.2 + 0.8);
    expect(box.min.x).toBeCloseTo(0);
    expect(box.max.x).toBeCloseTo(10);
  });

  it('leaves a gap where a bridge stands', () => {
    const full = createStoneBanks(line, style);
    const gap = createStoneBanks(line, style, [[8, 12]]);
    expect(gap.geometry.getAttribute('position').count).toBeLessThan(
      full.geometry.getAttribute('position').count,
    );
    const pos = gap.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      expect(x <= 4 + 1e-6 || x >= 6 - 1e-6).toBe(true);
    }
  });

  it('has no invalid numbers, and a colour and uv for every vertex', () => {
    const mesh = createStoneBanks(line, style);
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const a = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
      expect(a.count).toBe(mesh.geometry.getAttribute('position').count);
      for (const v of a.array) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('follows a curved canal', () => {
    const curve = Array.from({ length: 41 }, (_, i) => ({ x: i * 0.5, z: Math.sin(i * 0.15) * 3 }));
    const box = boundsOf(createStoneBanks(curve, style));
    expect(box.max.z).toBeGreaterThan(3 + 2);
    expect(box.min.z).toBeLessThan(-3 - 2);
  });
});

describe('createArchBridge', () => {
  const bridge = createArchBridge({ x: 0, z: 0 }, { x: 0, z: 1 }, 0);
  bridge.updateMatrixWorld(true);
  const ray = (x: number, y: number): THREE.Raycaster =>
    new THREE.Raycaster(new THREE.Vector3(x, y, -10), new THREE.Vector3(0, 0, 1));

  it('spans the canal and rises to a deck above the ground', () => {
    const box = boundsOf(bridge);
    expect(box.max.x).toBeCloseTo(BRIDGE.halfSpan);
    expect(box.min.x).toBeCloseTo(-BRIDGE.halfSpan);
    expect(box.max.y).toBeCloseTo(BRIDGE.deck);
    expect(box.max.z - box.min.z).toBeCloseTo(BRIDGE.length);
  });

  it('lets a boat through the arch along the canal, and blocks the piers and the crown', () => {
    expect(ray(0, 0.8).intersectObject(bridge).length).toBe(0);
    expect(ray(0, 1.2).intersectObject(bridge).length).toBe(0);
    expect(ray(3.5, 0.8).intersectObject(bridge).length).toBeGreaterThan(0);
    expect(ray(0, 1.8).intersectObject(bridge).length).toBeGreaterThan(0);
  });

  it('is turned to follow the canal direction', () => {
    const turned = createArchBridge({ x: 5, z: 5 }, { x: 1, z: 0 }, 6);
    const box = boundsOf(turned);
    expect(box.max.z - box.min.z).toBeCloseTo(BRIDGE.halfSpan * 2);
    expect(box.max.x - box.min.x).toBeCloseTo(BRIDGE.length);
    expect(box.min.y).toBeCloseTo(5);
  });
});

describe('createQuay', () => {
  it('stands on the chosen bank with bollards and lamps, clear of the canal', () => {
    const left = createQuay({ x: 0, z: 0 }, { x: 0, z: 1 }, 6, 1.5, 1);
    const box = boundsOf(left);
    expect(box.min.x).toBeGreaterThan(1.5 + 0.5);
    const right = createQuay({ x: 0, z: 0 }, { x: 0, z: 1 }, 6, 1.5, -1);
    expect(boundsOf(right).max.x).toBeLessThan(-(1.5 + 0.5));
    expect(left.children.length).toBeGreaterThan(8);
  });
});

describe('LockStructure', () => {
  it('is built from timber and iron with long balance beams, and opens its gates', () => {
    const lock = new LockStructure({ x: 0, z: 0 }, { x: 0, z: 1 }, 6);
    const m = getMaterials();
    const mats = new Set<THREE.Material>();
    lock.group.traverse((o) => {
      if (o instanceof THREE.Mesh) mats.add(o.material as THREE.Material);
    });
    expect(mats.has(m.timber)).toBe(true);
    expect(mats.has(m.darkTimber)).toBe(true);
    expect(mats.has(m.iron)).toBe(true);
    const beams = lock.group.children
      .filter((c) => c instanceof THREE.Group)
      .flatMap((g) => g.children)
      .filter(
        (c) =>
          (c as THREE.Mesh).geometry instanceof THREE.BoxGeometry &&
          ((c as THREE.Mesh).geometry as THREE.BoxGeometry).parameters.width > 3,
      );
    expect(beams.length).toBe(2);
    const gates = lock.group.children.filter((c) => c instanceof THREE.Group) as THREE.Group[];
    lock.setOpen(true);
    for (let i = 0; i < 200; i++) lock.update(frame({ dt: 1 / 30 }));
    expect(Math.abs(gates[0]?.rotation.y ?? 0)).toBeGreaterThan(1.2);
    lock.setOpen(false);
    for (let i = 0; i < 400; i++) lock.update(frame({ dt: 1 / 30 }));
    expect(Math.abs(gates[0]?.rotation.y ?? 1)).toBeLessThan(0.05);
  });
});

describe('World stonework', () => {
  it('lines both supply and outflow canals, with a bridge on each and a quay at the dock', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.group.updateMatrixWorld(true);
    const banks = world.group.children.filter(
      (c) =>
        c instanceof THREE.Mesh &&
        c !== world.walls.mesh &&
        (c.material as THREE.Material) === getMaterials().bank,
    );
    expect(banks).toHaveLength(2);
    const bridges = world.group.children.filter(
      (c) => c instanceof THREE.Mesh && (c.material as THREE.Material) === getMaterials().stone,
    ) as THREE.Mesh[];
    expect(bridges).toHaveLength(2);
    const edge = game.site.hm.halfExtent;
    for (const b of bridges) {
      const box = new THREE.Box3().setFromObject(b);
      expect(box.max.x).toBeLessThan(edge + 3);
      expect(box.min.x).toBeGreaterThan(-edge - 3);
      expect(box.max.z).toBeLessThan(edge + 3);
      expect(box.min.z).toBeGreaterThan(-edge - 3);
    }
  });

  it('builds for many maps without producing invalid geometry', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const map = generateMap(seed);
      const mesh = createStoneBanks(map.outflow, { halfWidth: 1.5, level: map.H, depth: 1 });
      for (const v of mesh.geometry.getAttribute('position').array)
        expect(Number.isFinite(v)).toBe(true);
      const mesh2 = createStoneBanks(map.feeder, { halfWidth: 1.5, level: map.H, depth: 1 });
      for (const v of mesh2.geometry.getAttribute('position').array)
        expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('stone lining runs the whole way', () => {
  it('reaches right to the map edge at both ends of the supply and outflow canals', () => {
    for (const seed of [1, 2, 3]) {
      const m = generateMap(seed, 65);
      const edge = m.hm.halfExtent;
      const style = { halfWidth: 1.5, level: m.H, depth: 1 };
      for (const line of [m.feeder, m.outflow]) {
        const first = line[0] as { x: number; z: number };
        const last = line[line.length - 1] as { x: number; z: number };
        const end = [first, last].find(
          (p) => Math.max(Math.abs(p.x), Math.abs(p.z)) > edge - 0.5,
        ) as {
          x: number;
          z: number;
        };
        expect(end).toBeDefined();
        expect(Math.max(Math.abs(end.x), Math.abs(end.z))).toBeGreaterThan(edge - 0.1);
        expect(m.hm.inside(end)).toBe(true);
        const b = new THREE.Box3().setFromObject(createStoneBanks(line, style));
        expect(
          Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z)),
        ).toBeGreaterThan(edge - 0.1);
      }
    }
  });

  it('stops at the bridge, inside it, so no stretch of canal is left without stone beside the arch', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.group.updateMatrixWorld(true);
    const banks = world.group.children.filter(
      (c) =>
        c instanceof THREE.Mesh &&
        c !== world.walls.mesh &&
        (c.material as THREE.Material) === getMaterials().bank,
    ) as THREE.Mesh[];
    const bridges = world.group.children.filter(
      (c) => c instanceof THREE.Mesh && (c.material as THREE.Material) === getMaterials().stone,
    ) as THREE.Mesh[];
    expect(bridges).toHaveLength(2);
    for (const bridge of bridges) {
      const centre = new THREE.Box3().setFromObject(bridge).getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(0, 0, 1).applyEuler(bridge.rotation);
      let nearest = Infinity;
      for (const bank of banks) {
        const pos = bank.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const dx = pos.getX(i) - centre.x;
          const dz = pos.getZ(i) - centre.z;
          const lateral = Math.abs(dx * dir.z - dz * dir.x);
          if (lateral > 6) continue;
          const alongCanal = Math.abs(dx * dir.x + dz * dir.z);
          if (alongCanal < 6) nearest = Math.min(nearest, alongCanal);
        }
      }
      expect(nearest).toBeLessThanOrEqual(BRIDGE.length / 2);
      expect(nearest).toBeGreaterThan(0.8);
    }
    void map;
  });
});
