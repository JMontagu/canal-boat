import { createPassengers } from '../src/view/people';
import { DECK_SPOTS } from '../src/view/world';
import { DEFAULT_CONFIG } from '../src/core/config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { dist } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { bridgeShape, soffitAt } from '../src/core/bridgeShape';
import { BOAT_SINK, BOAT_SWAY, BoatModel } from '../src/view/structures';
import { dig, makeGame, settle, surveyDig } from './helpers';

/** Seed 7's route crosses the village path near both ends, so it gets two bridges. */
function bridgedRoute(): ReturnType<typeof makeGame> {
  const g = makeGame(7, (c) => (c.path.enabled = true));
  dig(g.game, g.map.route);
  if (!g.game.site.connectedToDock) surveyDig(g.game, g.game.site.dockPoint);
  return g;
}

describe('undo and redo of path bridges (village-path AC-11)', () => {
  it('undo removes each line’s bridges and restores the path; redo brings them back, standing', () => {
    const { game, map } = bridgedRoute();
    const fp = game.site.footpath;
    expect(fp.bridges).toHaveLength(2);
    const points = fp.points.map((p) => ({ ...p }));
    const bridges = fp.bridges.map((b) => ({ ...b }));

    let revision = fp.revision;
    let changed = 0;
    while (game.undo()) {
      if (fp.revision !== revision) changed++;
      revision = fp.revision;
    }
    // Each bridge came with its own line, and goes with it.
    expect(changed).toBeGreaterThanOrEqual(2);
    expect(fp.bridges).toHaveLength(0);
    expect(fp.points).toEqual(map.path!.points);

    while (game.redo());
    expect(fp.points).toEqual(points);
    expect(fp.bridges.map((b) => ({ ...b, t0: 0 }))).toEqual(bridges.map((b) => ({ ...b, t0: 0 })));
    // Redone, they stand at once rather than rising again.
    for (const b of fp.bridges) expect(b.t0).toBe(-Infinity);
  });
});

const shape = bridgeShape(DEFAULT_CONFIG.bridge, DEFAULT_CONFIG.towpath);

describe('water and the boat under path bridges (village-path AC-12)', () => {
  it('a route dug across the path fills to the dock, and the boat moors there', () => {
    const { game, map } = bridgedRoute();
    const samples = game.site.path.samples;
    for (const b of game.site.footpath.bridges) {
      // Its crown a little to the towpath's side of the boat's line, on the canal's own level.
      const on = samples[b.i] as Pt;
      const crown = { x: on.x + b.dir.z * shape.crown, z: on.z - b.dir.x * shape.crown };
      expect(dist(b.at, crown)).toBeLessThan(1e-6);
      expect(b.level).toBe(map.H);
    }
    expect(game.toggleLock()).toBe('opened');
    settle(game, 300);
    expect(game.lockRun.water.wetCount).toBeGreaterThanOrEqual(samples.length);
    expect(game.lockRun.docked).toBe(true);
    const prof = game.lockRun.profile()!;
    for (const b of game.site.footpath.bridges) {
      expect((prof.bed[b.i] as number) + (prof.depth[b.i] as number)).toBeLessThanOrEqual(
        b.level + 1e-6,
      );
    }
  });

  it('the boat, at the top of its bob and rocking either way, fits under the arch', () => {
    const boat = new BoatModel();
    const level = 0;
    // Headed along the canal (+z), with the arch across it (x).
    for (const roll of [-1, 1]) {
      for (const pitch of [-1, 1]) {
        boat.place({ x: 0, z: 0 }, level - BOAT_SINK, { x: 0, z: 1 }, 0);
        boat.group.position.y = level - BOAT_SINK + BOAT_SWAY.bob;
        const inner = boat.group.children[0] as THREE.Group;
        inner.rotation.set(pitch * BOAT_SWAY.pitch, 0, roll * BOAT_SWAY.roll);
        boat.group.updateMatrixWorld(true);
        let worst = Infinity;
        const v = new THREE.Vector3();
        boat.group.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const pos = (o.geometry as THREE.BufferGeometry).getAttribute('position');
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            if (v.y - level <= 0) continue;
            worst = Math.min(worst, soffitAt(shape, v.x) - (v.y - level));
          }
        });
        // Clear of the stone by a hand's breadth or more.
        expect(worst).toBeGreaterThan(0.05);
      }
    }
  });
});

describe('the boat and its passengers under the bridges of 12 seeds', () => {
  /** The boat as it sails, with its passengers standing on the deck. */
  const laden = (): THREE.Group => {
    const boat = new BoatModel();
    const crowd = createPassengers();
    crowd.people.forEach((person, k) => {
      person.group.position.set(...(DECK_SPOTS[k] as [number, number, number]));
      boat.group.add(person.group);
    });
    return boat.group;
  };

  it('bridges AC-5: they pass under every bridge, clear of the masonry and the towpath', () => {
    const boat = laden();
    const v = new THREE.Vector3();
    let passed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { game, map } = makeGame(seed, (c) => (c.path.enabled = true));
      dig(game, map.route);
      if (!game.site.connectedToDock) surveyDig(game, game.site.dockPoint);
      const { samples } = game.site.path;
      for (const b of game.site.footpath.bridges) {
        passed++;
        for (let i = Math.max(1, b.i - 6); i <= Math.min(samples.length - 1, b.i + 6); i++) {
          const [a, p] = [samples[i - 1] as Pt, samples[i] as Pt];
          const len = dist(a, p) || 1;
          const way = { x: (p.x - a.x) / len, z: (p.z - a.z) / len };
          boat.position.set(p.x, b.level - BOAT_SINK + BOAT_SWAY.bob, p.z);
          boat.rotation.y = Math.atan2(way.x, way.z);
          boat.updateMatrixWorld(true);
          boat.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            const pos = (o.geometry as THREE.BufferGeometry).getAttribute('position');
            for (let k = 0; k < pos.count; k++) {
              v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
              // In the bridge's own space: `u` towards the towpath, `z` along the canal.
              const off = (v.x - b.at.x) * b.dir.x + (v.z - b.at.z) * b.dir.z;
              const y = v.y - b.level;
              if (y <= 0 || Math.abs(off) > b.width / 2) continue;
              const across = (v.x - b.at.x) * b.dir.z - (v.z - b.at.z) * b.dir.x + shape.crown;
              expect(soffitAt(shape, across) - y, `seed ${seed}`).toBeGreaterThan(0.05);
              expect(Math.abs(across), `seed ${seed}`).toBeLessThan(shape.channel / 2);
            }
          });
        }
      }
    }
    expect(passed).toBeGreaterThanOrEqual(12);
  });
});
