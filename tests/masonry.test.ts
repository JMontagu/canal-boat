import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LockStructure } from '../src/view/structures';
import type { Pt } from '../src/core/heightmap';
import { BRIDGE, createArchBridge, createQuay, createStoneBanks } from '../src/view/masonry';
import { getMaterials, stoneTexture, timberTexture } from '../src/view/materials';
import { generateMap, type MapData } from '../src/core/mapgen';
import { World } from '../src/view/world';
import { dig, frame, makeGame, surveyDig } from './helpers';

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

  it('runs unbroken: every stretch between samples has both walls and their coping (village-and-people AC-6)', () => {
    const mesh = createStoneBanks(line, style);
    // Two sides, five quads a side, six vertices a quad, for each of the 20 stretches.
    expect(mesh.geometry.getAttribute('position').count).toBe((line.length - 1) * 2 * 5 * 6);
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

/** The stone-lined lines of the map: the supply (feeder) and the outflow canals. */
const linedCanals = (map: MapData): Array<[string, Pt[]]> => [
  ['supply', map.feeder],
  ['outflow', map.outflow],
];

/** The stone meshes in the world, outside the quay and the lock (which stand on their own canals). */
function stoneMeshes(world: World): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  world.group.updateMatrixWorld(true);
  world.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh) return;
    if ((o.material as THREE.Material) !== getMaterials().stone) return;
    for (let p: THREE.Object3D | null = o; p; p = p.parent)
      if (p === world.quay || p === world.lock.group) return;
    out.push(o);
  });
  return out;
}

/** The arch bridges among stone meshes: the arch is an extruded profile. */
const arches = (stone: THREE.Mesh[]): THREE.Mesh[] =>
  stone.filter((m) => m.geometry instanceof THREE.ExtrudeGeometry);

/** Samples of `line` that have stone overhead: a ray down from high above meets a stone mesh. */
function coveredSamples(meshes: THREE.Mesh[], line: Pt[], level: number): number {
  const ray = new THREE.Raycaster();
  let covered = 0;
  for (const p of line) {
    ray.set(new THREE.Vector3(p.x, level + 50, p.z), new THREE.Vector3(0, -1, 0));
    if (ray.intersectObjects(meshes, false).some((h) => h.point.y > level + 0.25)) covered++;
  }
  return covered;
}

/** Bank meshes in the world: the stone lining of the supply and outflow canals. */
function liningOf(world: World): THREE.Mesh[] {
  return world.group.children.filter(
    (c) =>
      c instanceof THREE.Mesh &&
      c !== world.walls.mesh &&
      (c.material as THREE.Material) === getMaterials().bank,
  ) as THREE.Mesh[];
}

describe('World stonework', () => {
  it('lines both supply and outflow canals, with a quay at the dock', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    expect(liningOf(world)).toHaveLength(2);
    expect(world.quay.children.length).toBeGreaterThan(8);
  });

  it('village-and-people AC-6: on a new map no bridge stands over the supply or outflow canal, and the lining is unbroken, seeds 1 to 12', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game, cfg, map } = makeGame(seed, (c) => (c.path.enabled = true));
      const world = new World(new THREE.Scene(), game, cfg);
      const stone = stoneMeshes(world);
      expect(arches(stone), `seed ${seed}: bridges`).toHaveLength(0);
      for (const [name, line] of linedCanals(map)) {
        expect(coveredSamples(stone, line, map.H), `seed ${seed} ${name}`).toBe(0);
      }
      // One lining per canal, each with every stretch between its samples built.
      const counts = liningOf(world)
        .map((m) => m.geometry.getAttribute('position').count)
        .sort((x, y) => x - y);
      const expected = linedCanals(map)
        .map(([, line]) => (line.length - 1) * 2 * 5 * 6)
        .sort((x, y) => x - y);
      expect(counts, `seed ${seed}: lining`).toEqual(expected);
      world.dispose();
    }
  });

  it('village-and-people AC-6: the only bridges are the masons’ where a dug line crosses the village path', () => {
    const { game, cfg, map } = makeGame(7, (c) => (c.path.enabled = true));
    const world = new World(new THREE.Scene(), game, cfg);
    dig(game, map.route);
    if (!game.site.connectedToDock) surveyDig(game, game.site.dockPoint);
    world.update(0, 0, 0);
    expect(game.site.footpath.bridges.length).toBeGreaterThan(0);
    const stone = stoneMeshes(world);
    expect(arches(stone)).toHaveLength(game.site.footpath.bridges.length);
    for (const m of arches(stone)) {
      let p: THREE.Object3D | null = m;
      while (p && p !== world.pathBridges.group) p = p.parent;
      expect(p).toBe(world.pathBridges.group);
    }
    for (const [name, line] of linedCanals(map))
      expect(coveredSamples(stone, line, map.H), name).toBe(0);
    world.dispose();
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

describe('stone lining runs the whole way (village-and-people AC-4)', () => {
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
});
