import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { openingBeats } from '../src/core/opening';
import { CameraRig } from '../src/view/cameraRig';
import { ComeDown, gameplayView } from '../src/view/comeDown';
import { OpeningCamera } from '../src/view/openingCamera';
import { sharedMap } from './helpers';

const STEP = 1 / 60;
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** The rig as the opening hands it over, and the move that waits to bring it down. */
function afterOpening(seed = 7, aspect = 1.6) {
  const cfg = cloneConfig(DEFAULT_CONFIG);
  const map = sharedMap(seed);
  const rig = new CameraRig(map.hm, cfg, aspect);
  const { eye, look } = new OpeningCamera(map, cfg).shotAt(openingBeats(cfg.opening).lit, aspect);
  rig.takeOver(eye, look);
  const down = new ComeDown(rig, gameplayView(map), cfg);
  /** One frame, as the game runs it. */
  const step = (focus: { x: number; z: number } | null = null): void => {
    if (down.update(STEP)) return;
    rig.track(focus);
    rig.update(STEP);
  };
  return { cfg, map, rig, down, step };
}

/** The game's first view with no opening. */
function plainStart(seed: number) {
  const map = sharedMap(seed);
  const rig = new CameraRig(map.hm, cloneConfig(DEFAULT_CONFIG), 1.6);
  rig.pose = gameplayView(map);
  return rig;
}

describe('opening AC-10: the camera comes down on the first survey', () => {
  it.each(SEEDS)('smoothly, clear of the land, to just where the game starts (seed %i)', (seed) => {
    const { rig, map, down, step } = afterOpening(seed);
    const settled = rig.camera.position.clone();
    for (let i = 0; i < 60; i++) step();
    expect(rig.camera.position.distanceTo(settled)).toBeLessThan(0.05);

    down.start();
    const was = rig.camera.position.clone();
    const facing = rig.camera.getWorldDirection(new THREE.Vector3());
    const looked = facing.clone();
    let seconds = 0;
    let speed = 0;
    for (; down.moving && seconds < 10; seconds += STEP) {
      step();
      const now = rig.camera.position;
      const moved = now.distanceTo(was);
      expect(moved).toBeLessThan(25 * STEP);
      // No lurch: it gathers speed and loses it smoothly.
      expect(Math.abs(moved / STEP - speed)).toBeLessThan(1);
      speed = moved / STEP;
      expect(rig.camera.getWorldDirection(facing).angleTo(looked)).toBeLessThan(0.7 * STEP);
      expect(now.y - map.H).toBeGreaterThan(20);
      was.copy(now);
      looked.copy(facing);
    }
    expect(seconds).toBeCloseTo(DEFAULT_CONFIG.opening.comeDown, 1);

    const start = plainStart(seed);
    expect(rig.pose).toEqual(start.pose);
    expect(rig.camera.position).toEqual(start.camera.position);
    for (let i = 0; i < 30; i++) step();
    start.update(STEP);
    expect(rig.camera.position.distanceTo(start.camera.position)).toBeLessThan(1e-9);
  });

  it('once only', () => {
    const { rig, down, step } = afterOpening();
    down.start();
    while (down.moving) step();
    rig.orbit(300, 0);
    const { azimuth } = rig;
    down.start();
    expect(down.moving).toBe(false);
    step();
    expect(rig.azimuth).toBe(azimuth);
  });

  it('not once the player has moved the camera or opened the weir', () => {
    const { rig, down, step } = afterOpening();
    expect(down.cancel()).toBe(false);
    const { pose } = rig;
    down.start();
    for (let i = 0; i < 60; i++) step();
    expect(rig.azimuth).toBe(pose.azimuth);
    expect(rig.distance).toBe(pose.distance);
  });

  it('stopping where it is, for good, if they move it on the way', () => {
    const { rig, down, step } = afterOpening();
    down.start();
    for (let i = 0; i < 60; i++) step();
    const { distance } = rig;
    expect(down.cancel()).toBe(true);
    down.start();
    for (let i = 0; i < 60; i++) step();
    expect(rig.distance).toBe(distance);
  });

  it('reads how long it takes as it goes', () => {
    const { cfg, down, step } = afterOpening();
    down.start();
    step();
    expect(down.moving).toBe(true);
    cfg.opening.comeDown = 0;
    step();
    expect(down.moving).toBe(false);
  });
});

describe('opening AC-22: a line approved on the way down', () => {
  it('is followed only once the camera has settled', () => {
    const { rig, map, down, step } = afterOpening();
    const crew = { x: 10, z: 10 };
    down.start();
    for (let i = 0; i < 60; i++) step();
    while (down.moving) {
      step(crew);
      expect(rig.following).toBe(false);
    }
    expect(rig.pose).toEqual(gameplayView(map));
    for (let i = 0; i < 240; i++) step(crew);
    expect(rig.following).toBe(true);
    expect(Math.hypot(rig.target.x - crew.x, rig.target.z - crew.z)).toBeLessThan(0.5);
  });
});
