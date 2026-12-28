import * as THREE from 'three';
import { quaySide } from '../src/core/quayLink';
import { createQuay } from '../src/view/masonry';
import { describe, expect, it } from 'vitest';
import { quayEdge, PASSENGER_SPOTS } from '../src/view/people';
import { DECK_SPOTS, MOOR_SHIFT, World } from '../src/view/world';
import { Game } from '../src/core/game';
import { treeParams } from '../src/core/nature';
import { dig, finishDig, makeGame, settle, walledGame } from './helpers';

const treeParamsScale = (seed: number): number => treeParams(seed).scale;

function rayDown(x: number, z: number): THREE.Raycaster {
  return new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
}

describe('World', () => {
  it('floats the boat on the always-full lock water before anything is opened', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 0, 0);
    expect(world.boat.group.position.y).toBeCloseTo(map.H - 0.13, 1);
    expect(world.boat.group.position.x).toBeCloseTo(map.lock.pos.x);
  });

  it('treats a click on the lock as a toggle hit, and a click on empty ground as a miss', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 0, 0);
    world.group.updateMatrixWorld(true);
    expect(world.hitsLockOrBoat(rayDown(map.lock.pos.x, map.lock.pos.z))).toBe(true);
    expect(world.hitsLockOrBoat(rayDown(0, 40))).toBe(false);
  });

  it('treats a click on the boat away from the lock as a toggle hit too', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    dig(game, map.route);
    game.toggleLock();
    settle(game);
    world.update(1 / 60, 1, 0);
    world.group.updateMatrixWorld(true);
    const at = world.pointAt(game.lockRun.boat.s).pt;
    expect(Math.hypot(at.x - map.lock.pos.x, at.z - map.lock.pos.z)).toBeGreaterThan(20);
    expect(world.hitsLockOrBoat(rayDown(at.x, at.z))).toBe(true);
  });

  it('ignores a boat that has faded out', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    dig(game, map.route.slice(0, 30));
    game.toggleLock();
    for (let i = 0; i < 300; i++) game.update(1 / 30);
    world.update(1 / 60, 1, 0);
    world.group.updateMatrixWorld(true);
    const at = world.pointAt(game.lockRun.boat.s).pt;
    game.toggleLock();
    for (let i = 0; i < 20; i++) game.update(1 / 30);
    expect(game.lockRun.boat.alpha).toBeLessThan(0.3);
    world.update(1 / 60, 1, 0);
    world.group.updateMatrixWorld(true);
    expect(world.hitsLockOrBoat(rayDown(at.x, at.z))).toBe(false);
  });
});

describe('World: village and dock crowd', () => {
  it('builds the village on the map, with its houses at their positions', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.group.updateMatrixWorld(true);
    const village = world.villageGroup;
    expect(village).toBeDefined();
    map.village.houses.forEach((h, i) => {
      const g = village.children[i] as THREE.Group;
      expect(g.position.x).toBeCloseTo(h.x);
      expect(g.position.z).toBeCloseTo(h.z);
    });
  });

  it('puts the crowd on the quay beside the dock, off the water', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.group.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    for (const person of world.dockCrowd.people) {
      person.group.getWorldPosition(p);
      expect(Math.hypot(p.x - map.dock.pos.x, p.z - map.dock.pos.z)).toBeLessThan(7);
      expect(p.y).toBeCloseTo(map.H + 0.46);
      // Stand off the canal's axis, outside the water, on the quay.
      const d = { x: map.dock.dir.x, z: map.dock.dir.z };
      const lateral = Math.abs((p.x - map.dock.pos.x) * -d.z + (p.z - map.dock.pos.z) * d.x);
      expect(lateral).toBeGreaterThan(cfg.canal.width / 2 + 1);
    }
  });

  it('keeps the dock crowd clear of the village and every house', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.group.updateMatrixWorld(true);
    const p = new THREE.Vector3();
    for (const person of world.dockCrowd.people) {
      person.group.getWorldPosition(p);
      for (const h of map.village.houses)
        expect(Math.hypot(p.x - h.x, p.z - h.z)).toBeGreaterThan(h.radius + 8);
    }
  });

  it('has the crowd wait quietly, then cheer once the boat has docked', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    const arm = (): number =>
      Math.abs((world.dockCrowd.people[0]?.arms[0] as THREE.Group).rotation.z);
    world.update(1 / 60, 3, 0);
    expect(arm()).toBeLessThan(0.3);
    dig(game, map.route);
    game.toggleLock();
    for (let i = 0; i < 40; i++) {
      game.update(1 / 30);
      world.update(1 / 30, 3 + i / 30, 0);
    }
    expect(game.lockRun.docked).toBe(false);
    expect(arm()).toBeLessThan(0.3);
    settle(game);
    expect(game.lockRun.docked).toBe(true);
    world.update(1 / 60, 9, 0);
    expect(arm()).toBeGreaterThan(2);
  });

  it('keeps the villagers on the green, quietly standing', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 2, 0);
    expect(world.villagers.people.length).toBeGreaterThanOrEqual(3);
    for (const person of world.villagers.people) {
      expect(Math.abs((person.arms[0] as THREE.Group).rotation.z)).toBeLessThan(0.3);
      expect(
        Math.hypot(
          person.group.position.x - map.village.center.x,
          person.group.position.z - map.village.center.z,
        ),
      ).toBeLessThan(map.village.green);
    }
  });
});

function rayAt(x: number, y: number, z: number, dx = 0, dy = -1, dz = 0): THREE.Raycaster {
  return new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz).normalize());
}

describe('World: shadows and hover shimmer', () => {
  it('does not let the terrain cast shadows on itself, which put a dark patch on flat ground', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    expect(world.terrain.mesh.castShadow).toBe(false);
    expect(world.terrain.mesh.receiveShadow).toBe(true);
    // Buildings and trees still throw shadows onto it.
    let casters = 0;
    world.villageGroup.traverse((o) => {
      if (o instanceof THREE.Mesh && o.castShadow) casters++;
    });
    expect(casters).toBeGreaterThan(20);
  });

  it('knows whether the cursor is over the weir, the dock, the village or nothing', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 0, 0);
    world.group.updateMatrixWorld(true);
    expect(world.pick(rayAt(map.lock.pos.x, 40, map.lock.pos.z))).toBe('lock');
    const q = new THREE.Box3().setFromObject(world.quay).getCenter(new THREE.Vector3());
    expect(world.pick(rayAt(q.x, 40, q.z))).toBe('dock');
    const h = map.village.houses[0] as { x: number; z: number };
    expect(world.pick(rayAt(h.x, 40, h.z))).toBe('village');
    expect(world.pick(rayAt(0, 40, -50))).toBeNull();
  });

  it('shimmers the weir, the boat, the dock and the village, one at a time, and fades them', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    for (const target of ['lock', 'dock', 'village'] as const) {
      world.setHover(target);
      expect(world.hovered).toBe(target);
      for (let i = 0; i < 40; i++) world.update(1 / 60, i / 60, 0);
      expect(world.shimmerAmount(target)).toBeGreaterThan(0.9);
      for (const other of ['lock', 'dock', 'village'] as const) {
        if (other !== target) expect(world.shimmerAmount(other)).toBeLessThan(0.05);
      }
    }
    world.setHover(null);
    for (let i = 0; i < 120; i++) world.update(1 / 60, i / 60, 0);
    for (const t of ['lock', 'dock', 'village'] as const) expect(world.shimmerAmount(t)).toBe(0);
  });

  it('counts the boat as part of the weir, so it shimmers too and clicking it is a weir click', () => {
    const { game, cfg, map } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    dig(game, map.route);
    game.toggleLock();
    for (let i = 0; i < 200; i++) game.update(1 / 30);
    world.update(1 / 60, 1, 0);
    world.group.updateMatrixWorld(true);
    const at = world.pointAt(game.lockRun.boat.s).pt;
    expect(world.pick(rayAt(at.x, 40, at.z))).toBe('lock');
    world.setHover('lock');
    let shells = 0;
    world.boat.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.userData.noShimmer) shells++;
    });
    expect(shells).toBeGreaterThan(3);
  });
});

describe('World: passengers, mooring and retaining walls', () => {
  function sailToDock(unloadTime?: number): ReturnType<typeof makeGame> & { world: World } {
    const g = makeGame(7, (c) => {
      if (unloadTime !== undefined) c.boat.unloadTime = unloadTime;
    });
    const world = new World(new THREE.Scene(), g.game, g.cfg);
    dig(g.game, g.map.route);
    g.game.toggleLock();
    return { ...g, world };
  }
  const phaseOf = (g: ReturnType<typeof sailToDock>): string => g.game.lockRun.boat.phase;
  const step = (g: ReturnType<typeof sailToDock>, t: { v: number }): void => {
    g.game.update(1 / 30);
    t.v += 1 / 30;
    g.world.update(1 / 30, t.v, 0);
  };

  it('starts with three passengers standing on the boat’s deck', () => {
    const { game, cfg } = makeGame(7);
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 0, 0);
    expect(world.passengers.people).toHaveLength(3);
    world.boat.group.updateMatrixWorld(true);
    world.passengers.people.forEach((p, k) => {
      const [x, y, z] = DECK_SPOTS[k] as [number, number, number];
      const expected = world.boat.group.localToWorld(new THREE.Vector3(x, y, z));
      expect(p.group.position.distanceTo(expected)).toBeLessThan(0.05);
      expect(p.group.visible).toBe(true);
    });
  });

  it('moors the boat against the quay and the passengers walk ashore one after another', () => {
    const g = sailToDock();
    const t = { v: 0 };
    while (g.game.lockRun.boat.phase !== 'moored') step(g, t);
    const at = g.world.passengers.people.map((p) => p.group.position.clone());
    const spotWorld = (k: number): THREE.Vector3 => {
      const [lat, along] = PASSENGER_SPOTS[k] as [number, number];
      g.world.dockCrowd.group.updateMatrixWorld(true);
      return g.world.dockCrowd.group.localToWorld(
        new THREE.Vector3(quayEdge(g.cfg.canal.width / 2) + lat, 0.46, along),
      );
    };
    // Just moored: nobody has set off yet.
    g.world.boat.group.updateMatrixWorld(true);
    expect(
      at[0]?.distanceTo(g.world.boat.group.localToWorld(new THREE.Vector3(0, 0.5, 1.0))),
    ).toBeLessThan(0.6);
    const seenWalking = [false, false, false];
    while (g.game.lockRun.boat.phase === 'moored') {
      step(g, t);
      g.world.passengers.people.forEach((p, k) => {
        const d = p.group.position.distanceTo(spotWorld(k));
        if (d > 0.3 && d < 3) seenWalking[k] = true;
      });
    }
    expect(seenWalking.every(Boolean)).toBe(true);
    g.world.passengers.people.forEach((p, k) => {
      expect(p.group.position.distanceTo(spotWorld(k))).toBeLessThan(0.3);
    });
  });

  it('sets the passengers off in turn, not all at once', () => {
    const g = sailToDock();
    const t = { v: 0 };
    while (g.game.lockRun.boat.phase !== 'moored') step(g, t);
    while (g.game.lockRun.boat.unloadT < g.cfg.boat.unloadTime * 0.22) step(g, t);
    g.world.boat.group.updateMatrixWorld(true);
    const fromDeck = g.world.passengers.people.map((p, k) => {
      const [x, y, z] = DECK_SPOTS[k] as [number, number, number];
      return p.group.position.distanceTo(
        g.world.boat.group.localToWorld(new THREE.Vector3(x, y, z)),
      );
    });
    // The first has set off, the last is still on the deck.
    expect(fromDeck[0] as number).toBeGreaterThan(0.3);
    expect(fromDeck[2] as number).toBeLessThan(0.1);
  });

  it('edges the boat across to the quay while moored, and back to the middle when it leaves', () => {
    const g = sailToDock();
    const t = { v: 0 };
    while (g.game.lockRun.boat.phase !== 'moored') step(g, t);
    for (let i = 0; i < 40; i++) step(g, t);
    const end = g.game.site.path.samples[g.game.site.path.length - 1] as { x: number; z: number };
    const off = Math.hypot(
      g.world.boat.group.position.x - end.x,
      g.world.boat.group.position.z - end.z,
    );
    expect(off).toBeGreaterThan(MOOR_SHIFT * 0.8);
    expect(off).toBeLessThan(MOOR_SHIFT * 1.2);
    // towpath AC-19: toward the quay, not merely that far.
    const { dock } = g.game.site.map;
    const side = quaySide(dock.dir);
    const toward =
      (g.world.boat.group.position.x - end.x) * side.x +
      (g.world.boat.group.position.z - end.z) * side.z;
    expect(toward).toBeGreaterThan(MOOR_SHIFT * 0.8);
    // And the quay stands on that side.
    const quay = createQuay(dock.pos, dock.dir, g.game.site.map.H, g.cfg.canal.width / 2);
    const mid = new THREE.Box3().setFromObject(quay).getCenter(new THREE.Vector3());
    expect((mid.x - dock.pos.x) * side.x + (mid.z - dock.pos.z) * side.z).toBeGreaterThan(2);
    while (phaseOf(g) !== 'departing') step(g, t);
    for (let i = 0; i < 90; i++) step(g, t);
    expect(g.game.lockRun.boat.s).toBeGreaterThan(0);
  });

  it('has everyone cheer while the boat is moored, and calm down once it has gone', () => {
    const g = sailToDock();
    const t = { v: 0 };
    const arm = (): number =>
      Math.abs((g.world.dockCrowd.people[0]?.arms[0] as THREE.Group).rotation.z);
    while (g.game.lockRun.boat.phase !== 'moored') step(g, t);
    step(g, t);
    expect(arm()).toBeGreaterThan(2);
    while (phaseOf(g) !== 'gone') step(g, t);
    step(g, t);
    expect(arm()).toBeLessThan(0.3);
  });

  it('puts the passengers back on the boat when the weir is closed and the boat is back', () => {
    const g = sailToDock();
    const t = { v: 0 };
    while (phaseOf(g) !== 'gone') step(g, t);
    g.game.toggleLock();
    for (let i = 0; i < 500; i++) step(g, t);
    g.world.boat.group.updateMatrixWorld(true);
    g.world.passengers.people.forEach((p, k) => {
      const [x, y, z] = DECK_SPOTS[k] as [number, number, number];
      expect(
        p.group.position.distanceTo(g.world.boat.group.localToWorld(new THREE.Vector3(x, y, z))),
      ).toBeLessThan(0.1);
    });
  });

  it('draws the retaining walls into the world and keeps them in step with the game', () => {
    const { game, cfg } = walledGame();
    const world = new World(new THREE.Scene(), game, cfg);
    world.update(1 / 60, 1, 0);
    expect(world.group.children).toContain(world.walls.mesh);
    expect(world.walls.mesh.userData.segments).toBe(
      game.site.walls.runs.reduce((n, r) => n + r.length - 1, 0),
    );
    expect(world.walls.mesh.userData.segments).toBeGreaterThan(5);
  });
});

describe('World: trees and wildflowers', () => {
  const nature = (c: { nature: { treeDensity: number; flowerDensity: number } }): void => {
    c.nature.treeDensity = 1;
    c.nature.flowerDensity = 1;
  };

  it('grows trees and flowers across the map, and the village no longer plants its own', () => {
    const { game, cfg } = makeGame(7, nature);
    const world = new World(new THREE.Scene(), game, cfg);
    expect(world.group.children).toContain(world.trees.group);
    expect(world.group.children).toContain(world.flowers.group);
    expect(world.trees.standing).toBe(game.site.map.trees.length);
    expect(world.flowers.standing).toBe(game.site.map.flowers.length);
    expect(world.villageGroup.children).toHaveLength(game.site.map.village.houses.length + 2);
  });

  it('chops the trees and wilts the flowers in the way of an approved line, at the same time', () => {
    const { game, cfg, map } = makeGame(7, nature);
    const world = new World(new THREE.Scene(), game, cfg);
    // Put a tree and a flower right on the line the survey will take.
    const end = game.site.path.end as { x: number; z: number };
    const h = map.lock.dir;
    const on = { x: end.x + h.x * 12, z: end.z + h.z * 12 };
    map.trees.push({ x: on.x, z: on.z + 0.4, seed: 77 });
    map.flowers.push({ x: on.x + 1, z: on.z, seed: 88, color: 1, patch: 99 });
    const world2 = new World(new THREE.Scene(), new Game(map, cfg), cfg);
    const g = world2.game;
    g.beginSurvey(g.site.path.end as { x: number; z: number });
    g.updateSurvey({ x: end.x + h.x * 26, z: end.z + h.z * 26 });
    g.approveSurvey();
    expect(g.phase).toBe('clearing');
    const ti = map.trees.length - 1;
    const fi = map.flowers.length - 1;
    const trunkScale = (): number => {
      const m = new THREE.Matrix4();
      world2.trees.matrixOf(ti, m);
      return new THREE.Vector3().setFromMatrixScale(m).x;
    };
    const bloomScale = (): number => {
      const m = new THREE.Matrix4();
      world2.flowers.blooms.getMatrixAt(fi, m);
      return new THREE.Vector3().setFromMatrixScale(m).x;
    };
    const t0 = trunkScale();
    const b0 = bloomScale();
    let treeMoved = -1;
    let flowerMoved = -1;
    for (let k = 0; k < 400 && g.phase === 'clearing'; k++) {
      g.update(0.02);
      world2.update(0.02, g.time, 0);
      const m = new THREE.Matrix4();
      world2.trees.matrixOf(ti, m);
      const crownY = new THREE.Vector3(0, 0.5, 0).applyMatrix4(m).y;
      if (
        treeMoved < 0 &&
        Math.abs(crownY - (map.hm.groundAt(on.x, on.z + 0.4) + 2 * treeParamsScale(77))) > 0.05
      )
        treeMoved = g.time;
      if (flowerMoved < 0 && bloomScale() < b0 - 0.005) flowerMoved = g.time;
    }
    expect(treeMoved).toBeGreaterThan(0);
    expect(flowerMoved).toBeGreaterThan(0);
    expect(Math.abs(treeMoved - flowerMoved)).toBeLessThan(2.5);
    expect(g.phase).toBe('digging');
    world2.update(0.02, g.time, 0);
    expect(trunkScale()).toBe(0);
    expect(bloomScale()).toBe(0);
    expect(t0).toBeGreaterThan(0.5);
    void world;
    // Undoing the canal grows them back.
    finishDig(g);
    g.undo();
    world2.update(0.02, g.time, 0);
    expect(trunkScale()).toBeCloseTo(t0);
    expect(bloomScale()).toBeCloseTo(b0);
  });
});
