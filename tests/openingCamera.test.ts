import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { LOCK_BOW } from '../src/core/boat';
import type { MapData } from '../src/core/mapgen';
import { treeParams } from '../src/core/nature';
import { Opening, openingBeats } from '../src/core/opening';
import { CameraRig } from '../src/view/cameraRig';
import { BOAT_SINK, CargoBoat } from '../src/view/cargoBoat';
import { BEAM_HEIGHT, BEAM_RADIUS } from '../src/view/goal';
import { OpeningCamera } from '../src/view/openingCamera';
import { treeHeight } from '../src/view/trees';
import { makeGame, sharedMap } from './helpers';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
/** A laptop, and a phone held upright in a browser and with the page full screen. */
const LAPTOP = 16 / 10;
const PHONES = [402 / 664, 390 / 844];
const VIEWS = [LAPTOP, ...PHONES];
const STEP = 1 / 60;
const cfg = cloneConfig(DEFAULT_CONFIG);

const boat = new CargoBoat(cfg);
/** The boat's every corner, in its own space with the bow along +z from its middle. */
const hull: THREE.Vector3[] = [];
boat.group.updateMatrixWorld(true);
boat.group.traverse((o) => {
  if (!(o instanceof THREE.Mesh)) return;
  const at = o.geometry.getAttribute('position');
  for (let i = 0; i < at.count; i += 3)
    hull.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld));
});

/** A point `s` along the lock's heading from its middle, `d` to the right, `h` over the water. */
function place(map: MapData, s: number, d = 0, h = 0): THREE.Vector3 {
  const { pos, dir } = map.lock;
  return new THREE.Vector3(pos.x + dir.x * s - dir.z * d, map.H + h, pos.z + dir.z * s + dir.x * d);
}

/** The boat's corners with its bow at `bow`. */
function hullAt(map: MapData, bow: number): THREE.Vector3[] {
  const middle = place(map, bow - cfg.boat.length / 2, 0, -BOAT_SINK);
  const turn = Math.atan2(map.lock.dir.x, map.lock.dir.z);
  return hull.map((p) =>
    p
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), turn)
      .add(middle),
  );
}

function played(seed: number, aspect: number) {
  const map = sharedMap(seed);
  const film = new OpeningCamera(map, cfg);
  const stage = film.stage(aspect);
  const beats = openingBeats(cfg.opening);
  const opening = new Opening(cfg, () => stage);
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.5, 900);
  const at = (t: number): THREE.PerspectiveCamera => {
    const { eye, look } = film.shotAt(t, aspect);
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(look));
    camera.updateMatrixWorld();
    return camera;
  };
  return { map, film, stage, beats, opening, at };
}

/** Is `p` in the picture, no nearer its edge than `margin` of half its width or height? */
function inPicture(camera: THREE.PerspectiveCamera, p: THREE.Vector3, margin = 0): boolean {
  const v = p.clone().project(camera);
  return v.z < 1 && v.z > -1 && Math.abs(v.x) <= 1 - margin && Math.abs(v.y) <= 1 - margin;
}

const column = (map: MapData, h: number): THREE.Vector3 =>
  new THREE.Vector3(map.dock.pos.x, map.H + h, map.dock.pos.z);

/** Trees as the round crowns they are, on their trunks. */
function hiddenBy(map: MapData, from: THREE.Vector3, to: THREE.Vector3): boolean {
  const ray = new THREE.Ray(from.clone(), to.clone().sub(from).normalize());
  const reach = from.distanceTo(to);
  const p = new THREE.Vector3();
  for (let t = 0; t < reach; t += 0.25) {
    ray.at(t, p);
    if (map.hm.inside(p) && map.hm.surfaceAt(p.x, p.z) > p.y) return true;
  }
  return map.trees.some((tree) => {
    const high = treeHeight(tree.seed);
    const { crown, scale } = treeParams(tree.seed);
    const middle = new THREE.Vector3(
      tree.x,
      map.hm.surfaceAt(tree.x, tree.z) + high * 0.62,
      tree.z,
    );
    if (ray.distanceToPoint(middle) > high) return false;
    // Squash the crown to a ball, and the ray with it.
    const across = 1 / (crown * scale);
    const up = 1 / (high * 0.38);
    const squash = (v: THREE.Vector3) =>
      v
        .clone()
        .sub(middle)
        .multiply(new THREE.Vector3(across, up, across));
    const line = new THREE.Line3(squash(from), squash(to));
    return line.closestPointToPoint(new THREE.Vector3(), true, p).length() < 1;
  });
}

/** How much of the light's column land and trees hide, from its foot up. */
function columnHidden(map: MapData, eye: THREE.Vector3): number {
  let top = 0;
  for (let h = 0; h <= BEAM_HEIGHT; h += 0.5) if (hiddenBy(map, eye, column(map, h))) top = h;
  return top / BEAM_HEIGHT;
}

describe.each(SEEDS)('the opening on seed %i', (seed) => {
  it('opening AC-2: first shows no boat, ring, sky or light', () => {
    for (const aspect of VIEWS) {
      const { map, opening, at } = played(seed, aspect);
      const camera = at(0);
      for (const x of [-1, 0, 1]) {
        const top = new THREE.Vector3(x, 1, 0.5).unproject(camera).sub(camera.position).normalize();
        // Well under the horizon, so that no far land shows either.
        expect(Math.asin(top.y)).toBeLessThan(-0.1);
      }
      expect(opening.ring).toBe(false);
      for (let h = 0; h <= BEAM_HEIGHT; h++) expect(inPicture(camera, column(map, h))).toBe(false);
      expect(hullAt(map, opening.boat.bow).some((p) => inPicture(camera, p))).toBe(false);
      // The gates are in the picture, across its upper part.
      const gates = place(map, 2.1, 0, 0.4);
      expect(inPicture(camera, gates)).toBe(true);
      expect(gates.project(camera).y).toBeGreaterThan(0);
    }
  });

  it('opening AC-2: first shows an upright phone the water, not the wall of the lock', () => {
    for (const aspect of PHONES) {
      const { map, at } = played(seed, aspect);
      // The near end of the wall on our side, along its inner edge, is at the picture's edge or past it.
      for (const h of [0, 0.84])
        expect(place(map, -2.45, 1.56, h).project(at(0)).x).toBeGreaterThan(0.9);
    }
  });

  it('opening AC-3: the boat comes into the picture when its time comes', () => {
    for (const aspect of VIEWS) {
      const { map, opening, beats, at } = played(seed, aspect);
      let seen = Infinity;
      while (opening.time < beats.touch && seen === Infinity) {
        const camera = at(opening.time);
        if (hullAt(map, opening.boat.bow).some((p) => inPicture(camera, p))) seen = opening.time;
        opening.update(STEP);
      }
      expect(seen).toBeGreaterThan(beats.enter - STEP * 1.5);
      expect(seen).toBeLessThan(beats.enter + 0.35);
    }
  });

  it('opening AC-5: the end of the dry cut shows before the light', () => {
    for (const aspect of VIEWS) {
      const { map, beats, at } = played(seed, aspect);
      let cut = Infinity;
      let light = Infinity;
      for (let t = 0; t < beats.lit; t += STEP) {
        const camera = at(t);
        if (t < cut && t > beats.rise && inPicture(camera, place(map, 8.5))) {
          // Seen over the gates, not only behind them: the line to its bed clears their top rail.
          const from = camera.position;
          const f = (2.05 - sOf(map, from)) / (6.5 - sOf(map, from));
          if (from.y + (map.H - 0.6 - from.y) * f > map.H + 0.56) cut = t;
        }
        for (let h = 0; h <= BEAM_HEIGHT && light === Infinity; h += 2)
          if (inPicture(camera, column(map, h))) light = t;
      }
      expect(cut).toBeLessThan(beats.up);
      expect(light).toBeGreaterThan(cut + 0.3);
    }
  });

  it('opening AC-6: the closing view holds the boat, the ring and the whole light above it', () => {
    for (const aspect of VIEWS) {
      const { map, beats, at } = played(seed, aspect);
      for (const t of [beats.up, beats.lit]) {
        const last = at(t);
        expect(hullAt(map, LOCK_BOW).every((p) => inPicture(last, p, 0.01))).toBe(true);
        const r = (cfg.canal.width / 2 + 0.9) * cfg.survey.markerSize;
        const end = map.stub[map.stub.length - 1]!;
        for (const [x, z] of [
          [-r, 0],
          [r, 0],
          [0, -r],
          [0, r],
        ] as const)
          expect(inPicture(last, new THREE.Vector3(end.x + x, map.H + 0.5, end.z + z))).toBe(true);
        const right = new THREE.Vector3().setFromMatrixColumn(last.matrixWorld, 0);
        for (let h = 0; h <= BEAM_HEIGHT; h += 1)
          for (const side of [-BEAM_RADIUS, BEAM_RADIUS])
            expect(inPicture(last, column(map, h).addScaledVector(right, side), 0.02)).toBe(true);
        // One above the other, to within a tenth of the picture's width, which is 2 across.
        const ring = new THREE.Vector3(end.x, map.H, end.z).project(last);
        const foot = column(map, 0).project(last);
        const top = column(map, BEAM_HEIGHT).project(last);
        for (const light of [foot, top]) expect(Math.abs(light.x - ring.x)).toBeLessThan(0.2);
        expect(foot.y).toBeGreaterThan(ring.y + 0.2);
        // On a laptop it doesn't turn aside at all.
        if (aspect === LAPTOP) expect(Math.abs(foot.x - ring.x)).toBeLessThan(1e-3);
        // No sky over the land.
        const level = new THREE.Vector3(0, 1, 0.5).unproject(last).sub(last.position).normalize();
        expect(level.y).toBeLessThan(0);
      }
    }
  });

  it('opening AC-6: land and trees hide no more than the lowest fifth of the light', () => {
    for (const aspect of VIEWS) {
      const { map, beats, at } = played(seed, aspect);
      expect(columnHidden(map, at(beats.up).position)).toBeLessThanOrEqual(0.2);
    }
  });

  it('opening AC-7: the camera keeps clear of everything', () => {
    for (const aspect of VIEWS) {
      const { map, opening, beats, film } = played(seed, aspect);
      for (; opening.time < beats.lit; opening.update(STEP * 2)) {
        const { eye } = film.shotAt(opening.time, aspect);
        expectClear(map, eye);
        const near = Math.min(...hullAt(map, opening.boat.bow).map((p) => p.distanceTo(eye)));
        expect(near).toBeGreaterThan(1);
      }
    }
  });
});

/** The camera at `eye` is clear of the ground, the trees, the houses and the lock. */
function expectClear(map: MapData, eye: THREE.Vector3): void {
  // The near plane is half a unit off.
  expect(eye.y - map.hm.surfaceAt(eye.x, eye.z)).toBeGreaterThan(0.6);
  for (const t of map.trees) {
    const away = Math.hypot(t.x - eye.x, t.z - eye.z);
    const top = map.hm.surfaceAt(t.x, t.z) + treeHeight(t.seed);
    if (away < 2.8) expect(eye.y).toBeGreaterThan(top + 0.5);
  }
  for (const h of map.village.houses)
    if (Math.hypot(h.x - eye.x, h.z - eye.z) < h.radius + 1)
      expect(eye.y).toBeGreaterThan(map.hm.surfaceAt(h.x, h.z) + 7);
  // The lock: its beams and posts are under 1.2 high, its stone within 5 of its line.
  if (eye.y < map.H + 1.8) expect(Math.abs(sOf(map, eye))).toBeGreaterThan(3.5);
}

/** How far along the lock's heading `p` is from its middle. */
function sOf(map: MapData, p: THREE.Vector3): number {
  const { pos, dir } = map.lock;
  return (p.x - pos.x) * dir.x + (p.z - pos.z) * dir.z;
}

describe('the opening camera', () => {
  it('opening AC-2: startTurn turns a wide first view to the left, and leaves an upright phone alone', () => {
    const map = sharedMap(7);
    const straight = cloneConfig(DEFAULT_CONFIG);
    straight.opening.startTurn = 0;
    const [turned, before] = [new OpeningCamera(map, cfg), new OpeningCamera(map, straight)];
    const left = (aspect: number): number => {
      const [a, b] = [turned, before].map((film) => film.shotAt(0, aspect).look);
      const way = (v: THREE.Vector3) => Math.atan2(v.z, v.x);
      return ((way(b!) - way(a!)) * 180) / Math.PI;
    };
    for (const aspect of [1.6, 16 / 9, 2.2])
      expect(left(aspect)).toBeCloseTo(cfg.opening.startTurn, 6);
    for (const aspect of [390 / 844, 402 / 664])
      for (let t = 0; t <= 12; t += 0.5)
        expect(turned.shotAt(t, aspect)).toEqual(before.shotAt(t, aspect));
  });

  it('opening AC-4: moves with no jump in place or direction', () => {
    for (const aspect of VIEWS) {
      const { film, beats } = played(7, aspect);
      let was = film.shotAt(0, aspect);
      for (let t = STEP; t < beats.lit + 0.5; t += STEP) {
        const now = film.shotAt(t, aspect);
        // At most 35 units and 60 degrees a second.
        expect(now.eye.distanceTo(was.eye)).toBeLessThan(35 * STEP);
        expect(now.look.angleTo(was.look)).toBeLessThan(1.05 * STEP);
        was = now;
      }
    }
  });

  it('opening AC-4: never falls back or looks down again until it has risen', () => {
    const { film, beats } = played(7, LAPTOP);
    let was = film.shotAt(beats.rise, LAPTOP);
    for (let t = beats.rise; t < beats.up; t += STEP) {
      const now = film.shotAt(t, LAPTOP);
      expect(now.eye.y).toBeGreaterThanOrEqual(was.eye.y - 1e-9);
      expect(now.look.y).toBeGreaterThanOrEqual(was.look.y - 1e-9);
      was = now;
    }
  });

  it('opening AC-4: hands over to the player just where it stands', () => {
    for (const seed of SEEDS)
      for (const aspect of VIEWS) {
        const { map, film, beats } = played(seed, aspect);
        const rig = new CameraRig(map.hm, cfg, aspect);
        const { eye, look } = film.shotAt(beats.lit, aspect);
        rig.standAt(eye, look);
        const facing = rig.camera.getWorldDirection(new THREE.Vector3());
        expect(rig.camera.position.distanceTo(eye)).toBeLessThan(1e-6);
        expect(facing.angleTo(look)).toBeLessThan(1e-3);
        rig.takeOver(eye, look);
        for (let i = 0; i < 60; i++) {
          rig.update(STEP);
          expect(rig.camera.position.distanceTo(eye)).toBeLessThan(0.02);
          expect(rig.camera.getWorldDirection(facing).angleTo(look)).toBeLessThan(2e-3);
        }
      }
  });

  it('opening AC-19: is still, makes one unbroken rise with a single peak, and is still', () => {
    for (const seed of SEEDS)
      for (const aspect of VIEWS) {
        const { film, beats } = played(seed, aspect);
        const speed = (t: number): number =>
          film.shotAt(t + STEP, aspect).eye.distanceTo(film.shotAt(t, aspect).eye) / STEP;
        for (let t = 0; t < beats.touch; t += STEP) expect(speed(t)).toBe(0);
        const speeds: number[] = [];
        for (let t = beats.rise; t < beats.up; t += STEP) speeds.push(speed(t));
        const peak = speeds.indexOf(Math.max(...speeds));
        expect(speeds[peak]).toBeGreaterThan(15);
        expect(speeds[peak]).toBeLessThan(21);
        for (let i = 1; i < speeds.length; i++) {
          // Climbing to the peak and falling from it, never the other way.
          const change = speeds[i]! - speeds[i - 1]!;
          expect(i <= peak ? change : -change).toBeGreaterThan(-1e-6);
          expect(Math.abs(change)).toBeLessThan(0.05 * speeds[peak]!);
        }
        expect(speeds[0]).toBeLessThan(0.05 * speeds[peak]!);
        expect(speeds[speeds.length - 1]).toBeLessThan(0.05 * speeds[peak]!);
        for (let t = beats.up; t < beats.lit + 5; t += STEP) expect(speed(t)).toBeLessThan(1e-9);
      }
  });

  it('opening AC-19: the dry cut is in the picture for at least 3.5 seconds of the rise', () => {
    for (const seed of SEEDS) {
      // The ground as it is dug: the sloped end of the cut, which faces the camera.
      const { hm } = makeGame(seed).game.site;
      for (const aspect of VIEWS) {
        const { map, beats, at } = played(seed, aspect);
        for (const s of [8, 8.5]) {
          const bed = place(map, s);
          bed.y = hm.surfaceAt(bed.x, bed.z);
          expect(bed.y).toBeLessThan(map.H - 0.1);
          let seen = 0;
          for (let t = beats.rise; t < beats.up; t += STEP) {
            const camera = at(t);
            // Seen over the gates: the line to it clears their top rail.
            const from = camera.position;
            const f = (2.05 - sOf(map, from)) / (s - sOf(map, from));
            const over = from.y + (bed.y - from.y) * f > map.H + 0.56;
            if (over && inPicture(camera, bed)) seen += STEP;
          }
          expect(seen, `${s} along on seed ${seed} at ${aspect}`).toBeGreaterThan(3.5);
        }
      }
    }
  });

  it('opening AC-7, AC-9: a skip from any moment is smooth, and keeps clear of everything', () => {
    for (const seed of SEEDS)
      for (const aspect of VIEWS) {
        const { map, film, stage, beats } = played(seed, aspect);
        const turn = Math.atan2(map.lock.dir.x, map.lock.dir.z);
        for (let at = 0; at < beats.lit; at += 0.5) {
          const opening = new Opening(cfg, () => stage);
          opening.update(at);
          const shot = () => film.shotAt(opening.time, aspect, opening.skipped);
          const before = film.shotAt(opening.time, aspect);
          opening.skip();
          let was = shot();
          expect(was.eye.distanceTo(before.eye)).toBe(0);
          let speed: number | null = null;
          while (!opening.done) {
            opening.update(STEP * 2);
            const now = shot();
            const { eye } = now;
            const goes = eye.distanceTo(was.eye) / (STEP * 2);
            expect(goes).toBeLessThan(95);
            if (speed !== null) expect(Math.abs(goes - speed)).toBeLessThan(16);
            speed = goes;
            expect(now.look.angleTo(was.look) / (STEP * 2)).toBeLessThan(2.2);
            was = now;
            expectClear(map, eye);
            // The eye in the boat's own space, which is quicker than moving the whole hull.
            const local = eye
              .clone()
              .sub(place(map, opening.boat.bow - cfg.boat.length / 2, 0, -BOAT_SINK))
              .applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn);
            if (local.length() < cfg.boat.length)
              expect(hull.some((p) => p.distanceToSquared(local) <= 1)).toBe(false);
          }
          // It ends just where the whole opening would have.
          const end = film.shotAt(beats.lit, aspect);
          expect(was.eye.distanceTo(end.eye)).toBeLessThan(1e-6);
          expect(was.look.angleTo(end.look)).toBeLessThan(1e-6);
        }
      }
  });
});
