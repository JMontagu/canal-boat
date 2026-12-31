import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LOCK_BOW } from '../src/core/boat';
import type { Pt } from '../src/core/heightmap';
import { HINGE } from '../src/core/hull';
import { keepOnWater, type Stretch } from '../src/core/waterArea';
import { rippleMap } from '../src/view/ripples';
import { World } from '../src/view/world';
import { dig, makeGame, surveyDig } from './helpers';

const DT = 1 / 30;

type Rig = ReturnType<typeof rig>;

/** A seeded game with its route dug and the world round it. */
function rig(seed: number, path = false) {
  const g = makeGame(seed, (c) => (c.path.enabled = path));
  const world = new World(new THREE.Scene(), g.game, g.cfg);
  dig(g.game, g.map.route);
  if (path && !g.game.site.connectedToDock) surveyDig(g.game, g.game.site.dockPoint);
  let t = 0;
  const step = (): void => {
    g.game.update(DT);
    t += DT;
    world.update(DT, t, 0);
  };
  step();
  return { ...g, world, step };
}

const mesh = (r: Rig, name: string): THREE.Mesh =>
  r.world.boatWater.group.getObjectByName(name) as THREE.Mesh;

/** How strongly the mesh is drawn now: 0 when it is not. */
const shown = (r: Rig, name: string): number => {
  const m = mesh(r, name);
  if (!m.visible || m.geometry.drawRange.count === 0) return 0;
  return (m.material as THREE.ShaderMaterial).uniforms.uOpacity?.value as number;
};

/** The points of the mesh that are drawn. */
function points(r: Rig, name: string): THREE.Vector3[] {
  const geo = mesh(r, name).geometry;
  const index = geo.getIndex() as THREE.BufferAttribute;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const used = new Set<number>();
  for (let i = 0; i < geo.drawRange.count; i++) used.add(index.getX(i));
  return [...used].map((i) => new THREE.Vector3().fromBufferAttribute(pos, i));
}

const until = (r: Rig, done: () => boolean, check?: () => void): void => {
  for (let i = 0; i < 6000 && !done(); i++) {
    r.step();
    check?.();
  }
  expect(done()).toBe(true);
};

const underWay = (r: Rig): void => {
  r.game.toggleLock();
  until(r, () => r.game.lockRun.boat.s > LOCK_BOW + 20);
};

/** How far the point of the water's edge most disturbed now is, from 0 to 1. */
const disturbed = (): number => {
  let most = 0;
  const { x, y } = rippleMap.uniforms.uRippleCorner.value;
  for (let i = 0; i < 256; i++)
    for (let j = 0; j < 256; j++) most = Math.max(most, rippleMap.at(x + i / 4, y + j / 4));
  return most;
};

describe("the boat's marks on the water", () => {
  it('boat-and-completion AC-22: a band lies round the waiting boat, at the water, and turns with it', () => {
    const r = rig(7);
    expect(shown(r, 'waterline')).toBeGreaterThan(0);
    for (const p of points(r, 'waterline')) expect(p.y).toBeCloseTo(r.map.H + 0.026, 4);
    underWay(r);
    const { pt, dir } = r.game.lockRun.boatPose();
    const along = points(r, 'waterline').map((p) => (p.x - pt.x) * dir.x + (p.z - pt.z) * dir.z);
    expect(Math.max(...along)).toBeGreaterThan(r.cfg.boat.length / 2);
    expect(Math.min(...along)).toBeLessThan(-r.cfg.boat.length / 2);
  });

  it('boat-and-completion AC-23, AC-31: no wake while waiting, growing as it sets off, gone once stopped', () => {
    const r = rig(7);
    for (const name of ['wake', 'ripple', 'stirred']) expect(shown(r, name)).toBe(0);
    r.game.toggleLock();
    until(r, () => r.game.lockRun.boat.moving);
    const first = shown(r, 'wake');
    for (let i = 0; i < 45; i++) r.step();
    expect(shown(r, 'wake')).toBeGreaterThan(first);
    expect(shown(r, 'ripple')).toBeGreaterThan(0);
    r.cfg.boat.speed = 0;
    for (let i = 0; i < 60; i++) r.step();
    for (const name of ['wake', 'ripple', 'stirred']) expect(shown(r, name)).toBe(0);
  });

  it('boat-and-completion AC-24: the wake starts at the stern post and follows its path without a jump', () => {
    const r = rig(7);
    r.game.toggleLock();
    until(r, () => r.game.lockRun.boat.moving);
    let last: Pt | null = null;
    let worst = 0;
    until(
      r,
      () => r.game.lockRun.boat.phase === 'gone',
      () => {
        const run = r.game.lockRun;
        const head = run.sternPath(r.cfg.boat.wakeLength)[0]?.pt as Pt;
        const { pt, dir } = run.boatPose();
        const aft = (HINGE - 0.5) * r.cfg.boat.length;
        expect(head.x).toBeCloseTo(pt.x - dir.x * aft, 6);
        expect(head.z).toBeCloseTo(pt.z - dir.z * aft, 6);
        if (last) worst = Math.max(worst, Math.hypot(head.x - last.x, head.z - last.z));
        last = head;
      },
    );
    expect(worst).toBeLessThan(3 * r.cfg.boat.speed * DT);
  });

  it('boat-and-completion AC-25: on seeds 1 to 12 no part of the wake or band leaves the water', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = rig(seed);
      r.game.toggleLock();
      let n = 0;
      until(
        r,
        () => r.game.lockRun.boat.phase === 'gone' || n > 1500,
        () => {
          if (n++ % 20) return;
          const view = r.world.boatWater as unknown as {
            water(p: unknown, c: unknown, m: number): Stretch[];
          };
          const run = r.game.lockRun;
          const water = view.water(run.profile(), r.cfg, run.boat.s - r.cfg.boat.length / 2);
          for (const name of ['waterline', 'wake', 'ripple', 'stirred']) {
            if (!shown(r, name)) continue;
            for (const p of points(r, name)) {
              const kept = keepOnWater(p, water);
              expect(Math.hypot(kept.x - p.x, kept.z - p.z), `${seed} ${name}`).toBeLessThan(1e-3);
            }
          }
        },
      );
    }
  }, 120_000);

  it('boat-and-completion AC-26: the marks fade with the boat, and no old wake shows next time', () => {
    const r = rig(7);
    underWay(r);
    expect(shown(r, 'wake')).toBeGreaterThan(0);
    r.game.toggleLock();
    until(r, () => r.game.lockRun.boat.alpha === 0);
    for (const name of ['waterline', 'wake', 'ripple', 'stirred']) expect(shown(r, name)).toBe(0);
    until(r, () => r.game.lockRun.boat.alpha === 1);
    until(r, () => r.game.lockRun.water.state === 'closed');
    expect(shown(r, 'wake')).toBe(0);
    expect(disturbed()).toBe(0);
    // And at the end of the outflow.
    r.game.toggleLock();
    until(r, () => r.game.lockRun.boat.phase === 'gone');
    for (const name of ['waterline', 'wake', 'ripple', 'stirred']) expect(shown(r, name)).toBe(0);
  });

  it('boat-and-completion AC-28: each setting takes effect at once, even under way, and 0 leaves no trace', () => {
    const r = rig(7);
    underWay(r);
    const count = (): number => mesh(r, 'wake').geometry.drawRange.count;
    const long = count();
    r.cfg.boat.wakeLength = 3;
    r.step();
    expect(count()).toBeLessThan(long);
    r.cfg.boat.wake = 0;
    r.cfg.boat.waterline = 0;
    r.step();
    for (const name of ['waterline', 'wake', 'ripple', 'stirred']) expect(shown(r, name)).toBe(0);
    expect(disturbed()).toBe(0);
  });

  it('boat-and-completion AC-29: the marks add nothing to hover, click or shimmer', () => {
    const r = rig(7);
    underWay(r);
    r.world.setHover('lock');
    r.step();
    let shells = 0;
    r.world.boatWater.group.traverse((o) => {
      if (o.userData.noShimmer) shells++;
    });
    expect(shells).toBe(0);
    expect(r.world.boat.group.getObjectByName('wake')).toBeUndefined();
  });

  it('boat-and-completion AC-32, AC-33: the banks are disturbed behind the boat, for a while after it stops', () => {
    const r = rig(7);
    underWay(r);
    expect(shown(r, 'stirred')).toBeGreaterThan(0);
    expect(disturbed()).toBeGreaterThan(0.3);
    r.cfg.boat.speed = 0;
    for (let i = 0; i < 90; i++) r.step();
    expect(disturbed()).toBeGreaterThan(0.1);
    for (let i = 0; i < r.cfg.boat.wakeLinger * 30; i++) r.step();
    expect(disturbed()).toBe(0);
  });

  it('boat-and-completion AC-33, AC-25: under a bridge the water and its swells end at the towpath, not under it', () => {
    // Seed 7's route crosses the village path, so it gets two bridges.
    const r = rig(7, true);
    const [bridge] = r.game.site.footpath.bridges;
    expect(bridge).toBeDefined();
    const on = r.game.site.path.samples[bridge!.i] as Pt;
    const { dir } = bridge!;
    const hole = r.cfg.bridge.channel / 2;
    r.game.toggleLock();
    until(r, () => r.game.lockRun.water.wetCount > 0 && r.game.lockRun.boat.arrived);
    const water = r.world.water.group.getObjectByProperty('type', 'Mesh') as THREE.Mesh;
    const pos = water.geometry.getAttribute('position') as THREE.BufferAttribute;
    const weight = water.geometry.getAttribute('aSwell') as THREE.BufferAttribute;
    let edges = 0;
    for (let i = 0; i < water.geometry.drawRange.count; i++) {
      const v = (water.geometry.getIndex() as THREE.BufferAttribute).getX(i);
      const [x, z] = [pos.getX(v) - on.x, pos.getZ(v) - on.z];
      if (weight.getZ(v) === 0 || Math.abs(x * dir.x + z * dir.z) > bridge!.width / 2) continue;
      edges++;
      expect(Math.abs(x * dir.z - z * dir.x)).toBeLessThan(hole + 0.15); // The canal may curve a little under it.
    }
    expect(edges).toBeGreaterThan(0);
  });
});
