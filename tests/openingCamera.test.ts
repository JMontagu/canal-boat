import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import type { MapData } from '../src/core/mapgen';
import { treeParams } from '../src/core/nature';
import { Opening, openingBeats } from '../src/core/opening';
import { CameraRig } from '../src/view/cameraRig';
import { BOAT_SINK, CargoBoat } from '../src/view/cargoBoat';
import { BEAM_HEIGHT } from '../src/view/goal';
import { OpeningCamera } from '../src/view/openingCamera';
import { treeHeight } from '../src/view/trees';
import { sharedMap } from './helpers';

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
  const beats = openingBeats(cfg.opening, stage.narrow);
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

  it('opening AC-3: the boat comes into the picture when its time comes, after the creaks', () => {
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
      expect(beats.creak).toBeLessThan(seen);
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
      expect(cut).toBeLessThan(beats.mid + STEP);
      expect(light).toBeGreaterThan(cut + 0.3);
    }
  });

  it('opening AC-6: the closing view holds the boat and the ring, and the light is seen', () => {
    for (const aspect of VIEWS) {
      const { map, stage, beats, at } = played(seed, aspect);
      expect(stage.narrow).toBe(aspect !== LAPTOP);
      const lightIn = (t: number): boolean => {
        const camera = at(t);
        return [9, 14, 18].every((h) => inPicture(camera, column(map, h)));
      };
      const last = at(beats.lit);
      expect(hullAt(map, 2).every((p) => inPicture(last, p))).toBe(true);
      const r = (cfg.canal.width / 2 + 0.9) * cfg.survey.markerSize;
      for (const [s, d] of [
        [6 - r, 0],
        [6 + r, 0],
        [6, -r],
        [6, r],
      ] as const)
        expect(inPicture(last, place(map, s, d, 0.5))).toBe(true);
      if (!stage.narrow) expect(lightIn(beats.lit)).toBe(true);
      let held = 0;
      for (let t = beats.up; t <= beats.lit; t += STEP) if (lightIn(t)) held += STEP;
      expect(held).toBeGreaterThanOrEqual(1);
    }
  });

  it('opening AC-6: land and trees hide no more than the lower half of the light', () => {
    const { map, beats, at } = played(seed, LAPTOP);
    const hidden = [beats.up, beats.lit].map((t) => columnHidden(map, at(t).position));
    expect(Math.max(...hidden)).toBeLessThanOrEqual(0.5);
  });

  it('opening AC-7: the camera keeps clear of everything', () => {
    for (const aspect of VIEWS) {
      const { map, opening, beats, film } = played(seed, aspect);
      for (; opening.time < beats.lit; opening.update(STEP * 2)) {
        const { eye } = film.shotAt(opening.time, aspect);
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
        const near = Math.min(...hullAt(map, opening.boat.bow).map((p) => p.distanceTo(eye)));
        expect(near).toBeGreaterThan(1);
      }
    }
  });
});

/** How far along the lock's heading `p` is from its middle. */
function sOf(map: MapData, p: THREE.Vector3): number {
  const { pos, dir } = map.lock;
  return (p.x - pos.x) * dir.x + (p.z - pos.z) * dir.z;
}

describe('the opening camera', () => {
  it('opening AC-4: moves with no jump in place or direction', () => {
    for (const aspect of VIEWS) {
      const { film, beats } = played(7, aspect);
      let was = film.shotAt(0, aspect);
      for (let t = STEP; t < beats.lit + 0.5; t += STEP) {
        const now = film.shotAt(t, aspect);
        // At most 20 units and 60 degrees a second.
        expect(now.eye.distanceTo(was.eye)).toBeLessThan(20 * STEP);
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

  it('opening AC-19: is still, rises, nearly stops, moves back and up, and is still', () => {
    for (const aspect of VIEWS) {
      const { film, beats } = played(7, aspect);
      const speed = (t: number): number =>
        film.shotAt(t + STEP, aspect).eye.distanceTo(film.shotAt(t, aspect).eye) / STEP;
      for (let t = 0; t < beats.touch; t += STEP) expect(speed(t)).toBe(0);
      const peak = (a: number, b: number): number => {
        let most = 0;
        for (let t = a; t < b; t += STEP) most = Math.max(most, speed(t));
        return most;
      };
      const [up, back] = [peak(beats.rise, beats.mid), peak(beats.mid, beats.up)];
      expect(up).toBeGreaterThan(4);
      expect(back).toBeGreaterThan(4);
      // Neither rise is much the faster, and they nearly stop between.
      expect(Math.max(up, back) / Math.min(up, back)).toBeLessThan(1.5);
      expect(speed(beats.mid - STEP / 2)).toBeLessThan(0.1 * up);
      for (let t = beats.up; t < beats.land; t += STEP) expect(speed(t)).toBeLessThan(1e-9);
      for (let t = 0; t < beats.lit; t += STEP)
        expect(Math.abs(speed(t + STEP) - speed(t))).toBeLessThan(0.6);
      expect(speed(beats.lit)).toBeLessThan(1e-9);
    }
  });
});
