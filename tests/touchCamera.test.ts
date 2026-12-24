import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { Heightmap } from '../src/core/heightmap';
import { CameraRig } from '../src/view/cameraRig';
import { TouchCamera, type Screen } from '../src/view/touchCamera';

const W = 400;
const H = 800;

function setup() {
  const hm = new Heightmap(257, 0.5);
  hm.original.fill(2);
  hm.surface.fill(2);
  const rig = new CameraRig(hm, cloneConfig(DEFAULT_CONFIG), W / H);
  rig.target.set(0, 2, 0);
  rig.setDistance(46);
  for (let i = 0; i < 40; i++) rig.update(0);
  const cam = new TouchCamera(rig, () => ({ width: W, height: H }));
  return { rig, cam };
}

const near = (a: { x: number; z: number } | null, b: { x: number; z: number } | null, d = 0.05) => {
  expect(a && b).toBeTruthy();
  if (!a || !b) return;
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(d);
};

/** Two fingers, `r` apart either side of `c`, at `angle`. */
const pair = (c: Screen, r: number, angle: number): [Screen, Screen] => [
  { x: c.x - Math.cos(angle) * r, y: c.y - Math.sin(angle) * r },
  { x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r },
];

describe('TouchCamera', () => {
  it('camera-and-controls AC-10: a one-finger drag keeps the land under the finger', () => {
    const { rig, cam } = setup();
    const from = { x: 200, y: 500 };
    const to = { x: 260, y: 420 };
    const land = cam.ground(from);
    cam.drag(from, to);
    near(cam.ground(to), land);
    expect(rig.following).toBe(false);
  });

  it('camera-and-controls AC-7: a two-finger drag keeps the land between the fingers', () => {
    const { cam } = setup();
    const [a, b] = pair({ x: 200, y: 400 }, 60, 0);
    const [c, d] = pair({ x: 150, y: 470 }, 60, 0);
    const land = cam.ground({ x: 200, y: 400 });
    cam.twoFinger(a, b, c, d, true);
    near(cam.ground({ x: 150, y: 470 }), land);
  });

  it('camera-and-controls AC-7: a pinch zooms about the fingers, within the zoom limits', () => {
    const { rig, cam } = setup();
    const centre = { x: 240, y: 520 };
    const land = cam.ground(centre);
    const [a, b] = pair(centre, 50, 0.4);
    const [c, d] = pair(centre, 100, 0.4);
    cam.twoFinger(a, b, c, d, false);
    expect(rig.distance).toBeCloseTo(23);
    near(cam.ground(centre), land);
    for (let i = 0; i < 20; i++) cam.twoFinger(a, b, c, d, false);
    expect(rig.distance).toBe(DEFAULT_CONFIG.camera.minZoom);
    for (let i = 0; i < 40; i++) cam.twoFinger(c, d, a, b, false);
    expect(rig.distance).toBe(DEFAULT_CONFIG.camera.maxZoom);
  });

  it('camera-and-controls AC-7: a twist turns the view by the angle the fingers turn', () => {
    const { rig, cam } = setup();
    const centre = { x: 200, y: 400 };
    const az = rig.azimuth;
    const polar = rig.polar;
    const [a, b] = pair(centre, 80, 0);
    const [c, d] = pair(centre, 80, 0.3);
    cam.twoFinger(a, b, c, d, false);
    expect(Math.abs(rig.azimuth - az)).toBeCloseTo(0.3);
    expect(rig.polar).toBe(polar);
    // Seen from above, the land turns with the fingers: a finger's land stays near it.
    const top = setup();
    top.rig.polar = 0.15;
    top.rig.setDistance(40);
    const landA = top.cam.ground(a);
    top.cam.twoFinger(a, b, c, d, false);
    near(top.cam.ground(c), landA, 0.6);
  });

  it('camera-and-controls AC-8: pinching and twisting keep following; a pan stops it', () => {
    const { rig, cam } = setup();
    rig.track({ x: 5, z: 5 });
    expect(rig.following).toBe(true);
    const [a, b] = pair({ x: 200, y: 400 }, 50, 0);
    const [c, d] = pair({ x: 200, y: 400 }, 70, 0.2);
    cam.twoFinger(a, b, c, d, false);
    expect(rig.following).toBe(true);
    const [e, f] = pair({ x: 260, y: 400 }, 70, 0.2);
    cam.twoFinger(c, d, e, f, true);
    expect(rig.following).toBe(false);
    rig.track(null);
    rig.track({ x: 5, z: 5 });
    cam.drag({ x: 200, y: 400 }, { x: 220, y: 420 });
    expect(rig.following).toBe(false);
  });
});
