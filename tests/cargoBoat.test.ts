import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { poseOn } from '../src/core/boatPose';
import { LOCK_BOW } from '../src/core/boat';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { edgeOf } from '../src/core/earthworks';
import type { Pt } from '../src/core/heightmap';
import { BOAT_SINK, BOAT_SWAY, CargoBoat, HOLD_FLOOR, WET } from '../src/view/cargoBoat';
import { World } from '../src/view/world';
import { dig, makeGame, surveyDig } from './helpers';

const HARD_OVER = (DEFAULT_CONFIG.boat.rudderMax * Math.PI) / 180;

const size = (boat: CargoBoat): THREE.Vector3 => {
  boat.group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(boat.group, true).getSize(new THREE.Vector3());
};

const colour = (boat: CargoBoat, name: string): string => {
  const mesh = boat.group.getObjectByName(name) as THREE.Mesh;
  return `#${(mesh.material as THREE.MeshStandardMaterial).color.getHexString()}`;
};

describe('the cargo boat model', () => {
  it('boat-and-completion AC-8: is as long, rudder included, and as wide as the settings', () => {
    const s = size(new CargoBoat());
    expect(s.z).toBeCloseTo(DEFAULT_CONFIG.boat.length, 2);
    expect(s.x).toBeCloseTo(DEFAULT_CONFIG.boat.beam, 2);
  });

  it('takes a new size and colours, without being rebuilt', () => {
    const style = cloneConfig(DEFAULT_CONFIG);
    const boat = new CargoBoat(style);
    const geometry = (boat.group.getObjectByName('hull') as THREE.Mesh).geometry;
    style.boat.length = 8;
    style.boat.beam = 1.5;
    style.look.boatHull = '#ff0000';
    style.look.boatTimber = '#00ff00';
    style.look.boatCloth = '#0000ff';
    boat.configure(style);
    expect(size(boat).z).toBeCloseTo(8, 2);
    expect(size(boat).x).toBeCloseTo(1.5, 2);
    expect(colour(boat, 'hull')).toBe('#ff0000');
    expect(colour(boat, 'timber')).toBe('#00ff00');
    expect(colour(boat, 'cloth')).toBe('#0000ff');
    expect((boat.group.getObjectByName('hull') as THREE.Mesh).geometry).toBe(geometry);
  });

  it('keeps the water, at its highest on the rocking boat, out of the hold', () => {
    const half = DEFAULT_CONFIG.boat.length / 2;
    const water = BOAT_SINK + 0.02 + BOAT_SWAY.bob + half * Math.sin(BOAT_SWAY.pitch);
    expect(HOLD_FLOOR).toBeGreaterThan(water);
  });
});

describe('the paint and the wet rudder', () => {
  const mesh = (boat: CargoBoat, name: string): THREE.Mesh =>
    boat.group.getObjectByName(name) as THREE.Mesh;
  const vertices = (boat: CargoBoat, name: string): { at: THREE.Vector3; shade: number }[] => {
    const geo = mesh(boat, name).geometry;
    const pos = geo.getAttribute('position');
    const shade = geo.getAttribute('color');
    return Array.from({ length: pos.count }, (_, i) => ({
      at: new THREE.Vector3().fromBufferAttribute(pos, i),
      shade: shade.getX(i),
    }));
  };

  it('boat-and-completion AC-27: paints the roof’s edge red and a band on the tiller ochre, and nothing else', () => {
    const boat = new CargoBoat();
    const { look } = DEFAULT_CONFIG;
    const painted: string[] = [];
    boat.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const hex = colour(boat, o.name);
      if (hex === look.boatTrimRed || hex === look.boatTrimOchre) painted.push(o.name);
    });
    expect(painted.sort()).toEqual(['rudder-trimOchre', 'trimRed']);
    expect(colour(boat, 'trimRed')).toBe(look.boatTrimRed);
    expect(colour(boat, 'rudder-trimOchre')).toBe(look.boatTrimOchre);
    // The rim is a narrow strip along the roof's four edges, at roof height.
    const roof = vertices(boat, 'trimRed').map((v) => v.at);
    const box = new THREE.Box3().setFromPoints(roof);
    expect(box.min.y).toBeGreaterThan(0.9);
    const inner = roof.filter(
      (p) => Math.abs(p.x) < 0.37 && p.z > box.min.z + 0.06 && p.z < box.max.z - 0.06,
    );
    expect(inner).toEqual([]);
    // The band is near the handle, the tiller's foremost end.
    const band = vertices(boat, 'rudder-trimOchre').map((v) => v.at);
    const oak = vertices(boat, 'rudder-timber').map((v) => v.at);
    const handle = Math.max(...oak.map((p) => p.z));
    expect(Math.max(...band.map((p) => p.z))).toBeGreaterThan(handle - 0.25);
    expect(Math.min(...band.map((p) => p.z))).toBeGreaterThan(handle - 0.4);
  });

  it('boat-and-completion AC-27: darkens the rudder’s oak up to just above the water', () => {
    const boat = new CargoBoat();
    const blade = vertices(boat, 'rudder-timber').filter((v) => v.at.y < 0.6);
    const under = blade.filter((v) => v.at.y < WET.to - 1e-6);
    const over = blade.filter((v) => v.at.y > WET.to + 1e-6);
    expect(Math.max(...under.map((v) => v.shade))).toBeLessThan(
      Math.min(...over.map((v) => v.shade)),
    );
    // Above the water at rest, which lies this far up the boat.
    expect(WET.to).toBeGreaterThan(BOAT_SINK + 0.02);
  });
});

describe('the swinging rudder', () => {
  /** Where the rudder's aftmost point (the blade) and foremost (the tiller) are, in the boat. */
  const tips = (boat: CargoBoat): { blade: THREE.Vector3; tiller: THREE.Vector3 } => {
    boat.group.updateMatrixWorld(true);
    const pts = pointsOf(boat.group.getObjectByName('rudder') as THREE.Object3D);
    const by = (f: (a: THREE.Vector3, b: THREE.Vector3) => boolean): THREE.Vector3 =>
      pts.reduce((a, b) => (f(b, a) ? b : a));
    return { blade: by((b, a) => b.z < a.z), tiller: by((b, a) => b.z > a.z) };
  };

  it('boat-and-completion AC-16: swings blade and tiller to opposite sides, the blade inside', () => {
    const boat = new CargoBoat();
    // Positive is a turn that swings the bow toward +x.
    boat.setRudder(0.6);
    expect(tips(boat).blade.x).toBeGreaterThan(0.2);
    expect(tips(boat).tiller.x).toBeLessThan(-0.2);
    boat.setRudder(0);
    expect(Math.abs(tips(boat).blade.x)).toBeLessThan(0.1);
  });

  it("boat-and-completion AC-16: shows the angle it is given, whatever the boat's size", () => {
    const style = cloneConfig(DEFAULT_CONFIG);
    const boat = new CargoBoat(style);
    const rudder = boat.group.getObjectByName('rudder') as THREE.Object3D;
    /** The angle on screen of the rudder's fore and aft line. */
    const shown = (): number => {
      boat.group.updateMatrixWorld(true);
      const hinge = rudder.localToWorld(new THREE.Vector3());
      const aft = rudder.localToWorld(new THREE.Vector3(0, 0, -1)).sub(hinge);
      return Math.atan2(aft.x, -aft.z);
    };
    boat.setRudder(0.6);
    expect(shown()).toBeCloseTo(0.6, 5);
    style.boat.length = 8;
    style.boat.beam = 2.5;
    boat.configure(style);
    expect(shown()).toBeCloseTo(0.6, 5);
  });
});

/** Every point of the boat as it is drawn, in the world. */
function pointsOf(group: THREE.Object3D): THREE.Vector3[] {
  group.updateMatrixWorld(true);
  const out: THREE.Vector3[] = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.noShimmer) return;
    const pos = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let k = 0; k < pos.count; k++)
      out.push(new THREE.Vector3().fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld));
  });
  return out;
}

/** The box round each solid piece of a mesh, which may be many parts joined into one. */
function piecesOf(mesh: THREE.Mesh): THREE.Box3[] {
  const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const pos = flat.getAttribute('position');
  const up = new Map<string, string>();
  const root = (k: string): string => {
    let at = k;
    while (up.get(at) !== at) at = up.get(at) as string;
    up.set(k, at);
    return at;
  };
  const corners = Array.from({ length: pos.count }, (_, i) => {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const key = v
      .toArray()
      .map((c) => Math.round(c * 1e4))
      .join();
    if (!up.has(key)) up.set(key, key);
    return { v, key };
  });
  // The corners of a triangle are of one piece, and so are triangles that share a corner.
  for (let i = 0; i < corners.length; i += 3)
    for (const j of [i + 1, i + 2]) up.set(root(corners[j]!.key), root(corners[i]!.key));
  const boxes = new Map<string, THREE.Box3>();
  for (const { v, key } of corners) {
    const box = boxes.get(root(key)) ?? new THREE.Box3();
    boxes.set(root(key), box.expandByPoint(v));
  }
  return [...boxes.values()];
}

describe('the cargo boat in the lock', () => {
  it.each([
    ['along the seed’s route', 0],
    ['bending as tightly as it can to one side, straight after the lock', 1],
    ['and to the other', -1],
  ])(
    'boat-and-completion AC-9, AC-19: touches no wall, gate or lining, %s',
    (_, turn) => {
      const { game, cfg, map } = makeGame(7);
      const world = new World(new THREE.Scene(), game, cfg);
      if (turn === 0) dig(game, map.route);
      else {
        const end = game.site.path.end as Pt;
        const { dir: d } = map.lock;
        // Well off to one side, so the line turns at the tightest radius from its first step.
        surveyDig(game, {
          x: end.x + d.x * 6 - d.z * turn * 9,
          z: end.z + d.z * 6 + d.x * turn * 9,
        });
        const after = game.site.path.end as Pt;
        const off = (after.x - end.x) * -d.z + (after.z - end.z) * d.x;
        expect(off * turn).toBeGreaterThan(5);
      }
      const pieces: Array<{ of: THREE.Mesh; box: THREE.Box3 }> = [];
      world.lock.group.traverse((o) => {
        if (o instanceof THREE.Mesh && !o.userData.noShimmer)
          pieces.push(...piecesOf(o).map((box) => ({ of: o, box })));
      });
      expect(pieces.length).toBeGreaterThan(10);
      const { pos, dir } = map.lock;
      const p = new THREE.Vector3();
      let time = 0;
      const check = (): number => {
        world.group.updateMatrixWorld(true);
        const points = pointsOf(world.boat.group);
        let farthest = -Infinity;
        for (const v of points) {
          const along = (v.x - pos.x) * dir.x + (v.z - pos.z) * dir.z;
          const across = (v.x - pos.x) * -dir.z + (v.z - pos.z) * dir.x;
          farthest = Math.max(farthest, along);
          // Within the supply canal's lining, which stands 1.39 either side.
          if (along < -2.2 && Math.abs(across) >= 1.39)
            expect.fail(`over the lining at ${along.toFixed(2)} along`);
        }
        for (const { of, box } of pieces) {
          const reach = box.clone().applyMatrix4(of.matrixWorld);
          const inverse = of.matrixWorld.clone().invert();
          for (const v of points) {
            if (reach.containsPoint(v) && box.containsPoint(p.copy(v).applyMatrix4(inverse)))
              expect.fail(`the boat meets the lock at ${time.toFixed(2)}s`);
          }
        }
        return farthest;
      };
      // A whole bob and roll, waiting.
      for (let i = 0; i < 40; i++, time += 0.2) {
        world.update(0.2, time, 0);
        // Shut gates: their faces are a little over 2 downstream of the lock's middle.
        expect(check()).toBeLessThan(2.05);
      }
      game.toggleLock();
      world.lock.setOpen(true);
      for (let i = 0; i < 400 && game.lockRun.boat.s < LOCK_BOW + 14; i++) {
        game.update(1 / 60);
        time += 1 / 60;
        world.update(1 / 60, time, 0);
        check();
      }
      expect(game.lockRun.boat.s).toBeGreaterThan(LOCK_BOW + 12);
    },
    120_000,
  );
});

describe('the cargo boat on the tightest bend', () => {
  it('boat-and-completion AC-11, AC-19: no part of it passes over either bank', () => {
    const R = DEFAULT_CONFIG.canal.minRadius;
    const arc = (s: number): Pt => ({ x: R * Math.sin(s / R), z: R * (1 - Math.cos(s / R)) });
    const boat = new CargoBoat();
    let worst = 0;
    const { length, pivot } = DEFAULT_CONFIG.boat;
    // Wherever the rudder swings.
    for (const rudder of [-HARD_OVER, 0, HARD_OVER]) {
      boat.setRudder(rudder);
      for (let bow = 8; bow < 16; bow += 0.5) {
        const pose = poseOn(arc, bow, length, pivot);
        boat.place(pose.pt, 0, pose.dir, bow);
        for (const v of pointsOf(boat.group))
          worst = Math.max(worst, Math.abs(Math.hypot(v.x, v.z - R) - R));
      }
    }
    expect(worst).toBeGreaterThan(0.5);
    expect(worst).toBeLessThan(edgeOf(DEFAULT_CONFIG.canal));
  });
});
