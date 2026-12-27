import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap } from '../src/core/heightmap';
import { CameraRig } from '../src/view/cameraRig';
import { sheetLevel } from '../src/view/modelSides';
import { sharedMap } from './helpers';

function rig(): CameraRig {
  const hm = new Heightmap(65, 1);
  hm.original.fill(5);
  hm.surface.fill(5);
  return new CameraRig(hm, cloneConfig(DEFAULT_CONFIG), 1.5);
}

describe('CameraRig', () => {
  it('never lets the camera go below the horizon', () => {
    const r = rig();
    r.orbit(0, -100000);
    expect(r.polar).toBeLessThan(Math.PI / 2);
    expect(r.camera.position.y).toBeGreaterThan(r.target.y);
    r.orbit(0, 100000);
    expect(r.polar).toBeGreaterThan(0);
  });

  it('survey-backdrop AC-16: never takes the camera down to the survey sheet', () => {
    const cfg = cloneConfig(DEFAULT_CONFIG);
    // The default, and the shallowest the panel lets the model be.
    cfg.sheet.sideDepth = 1;
    for (const seed of [1, 7, 12]) {
      const map = sharedMap(seed);
      const { hm } = map;
      const level = sheetLevel(map, cfg);
      const r = new CameraRig(hm, cfg, 1.5);
      // As low and as close as the camera goes, over the whole map.
      r.zoom(-50);
      r.orbit(0, -100000);
      for (let z = -70; z <= 70; z += 7) {
        for (let x = -70; x <= 70; x += 7) {
          r.shift(x - r.target.x, z - r.target.z);
          // Nothing is drawn nearer than the near plane, so it stays that far clear.
          expect(r.camera.position.y - r.camera.near, `seed ${seed}`).toBeGreaterThan(level);
        }
      }
    }
  });

  it('keeps the zoom distance within the configured limits', () => {
    const r = rig();
    r.zoom(-50);
    expect(r.distance).toBe(DEFAULT_CONFIG.camera.minZoom);
    r.zoom(50);
    expect(r.distance).toBe(DEFAULT_CONFIG.camera.maxZoom);
  });

  it('keeps the target inside the map', () => {
    const r = rig();
    r.move(1000, 1000);
    expect(Math.abs(r.target.x)).toBeLessThanOrEqual(32 - 4);
    expect(Math.abs(r.target.z)).toBeLessThanOrEqual(32 - 4);
  });

  it('panning moves the target and cancels following', () => {
    const r = rig();
    r.track({ x: 10, z: 0 });
    const x = r.target.x;
    r.pan(40, 0);
    expect(r.following).toBe(false);
    expect(r.target.x).not.toBe(x);
  });

  it('keyboard movement follows the view direction', () => {
    const r = rig();
    r.azimuth = 0;
    r.target.set(0, 5, 0);
    r.move(0, 3);
    expect(r.target.z).toBeCloseTo(-3);
    expect(r.target.x).toBeCloseTo(0);
  });

  it('drifts toward the follow target while following', () => {
    const r = rig();
    r.target.set(0, 5, 0);
    r.track({ x: 10, z: 0 });
    for (let i = 0; i < 120; i++) r.update(1 / 60);
    expect(r.target.x).toBeGreaterThan(8);
  });
});

describe('CameraRig following', () => {
  it('keeps following while the player zooms, and keeps the zoom they chose', () => {
    const r = rig();
    r.target.set(0, 5, 0);
    r.track({ x: 10, z: 0 });
    r.zoom(-0.3);
    r.zoom(-0.3);
    expect(r.following).toBe(true);
    for (let i = 0; i < 600; i++) r.update(1 / 60);
    expect(r.target.x).toBeGreaterThan(9);
    expect(r.distance).toBeLessThan(34);
  });

  it('keeps following while the player orbits or rotates, so they can look around the boat', () => {
    const r = rig();
    r.track({ x: 10, z: 0 });
    r.orbit(5, 3);
    r.rotate(0.1);
    expect(r.following).toBe(true);
  });

  it('stops following when the player pans or moves the camera, until something new starts', () => {
    const r = rig();
    r.track({ x: 10, z: 0 });
    r.pan(5, 0);
    expect(r.following).toBe(false);
    // Still the same work going on: the player's view stands.
    r.track({ x: 11, z: 0 });
    expect(r.following).toBe(false);
    r.track(null);
    r.track({ x: 10, z: 0 });
    r.move(1, 0);
    expect(r.following).toBe(false);
  });

  it('starts following when something starts, and stops when it is over', () => {
    const r = rig();
    r.track(null);
    expect(r.following).toBe(false);
    r.track({ x: 10, z: 0 });
    expect(r.following).toBe(true);
    r.track({ x: 12, z: 0 });
    expect(r.following).toBe(true);
    r.track(null);
    expect(r.following).toBe(false);
    r.track({ x: -5, z: 3 });
    expect(r.following).toBe(true);
  });
});
