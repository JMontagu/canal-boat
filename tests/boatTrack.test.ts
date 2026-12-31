import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { poseOn } from '../src/core/boatPose';
import { boatTrack } from '../src/core/boatTrack';
import { DEFAULT_CONFIG } from '../src/core/config';
import { dist } from '../src/core/geometry';
import type { Pt } from '../src/core/heightmap';
import { quaySide } from '../src/core/quayLink';
import { CargoBoat } from '../src/view/cargoBoat';

/** A dock at the origin, its outflow running +x. */
const DOCK = { pos: { x: 0, z: 0 }, dir: { x: 1, z: 0 } };
const OUTFLOW: Pt[] = Array.from({ length: 33 }, (_, i) => ({ x: i * 0.5, z: 0 }));
const SIDE = quaySide(DOCK.dir);

/**
 * A straight canal to the dock, `degrees` off the outflow, coming from the quay's side or the far
 * one, ending `short` of the dock.
 */
function approachFrom(side: 'quay' | 'far', degrees: number, short = 0): Pt[] {
  const k = side === 'quay' ? 1 : -1;
  const a = (degrees * Math.PI) / 180;
  const from = { x: -Math.cos(a), z: k * SIDE.z * Math.sin(a) };
  return Array.from({ length: 61 }, (_, i) => {
    const r = short + (60 - i) * 0.5;
    return { x: from.x * r, z: from.z * r };
  });
}

/** The track's points by distance along it, and how far along the dock is. */
function measured(dug: Pt[]) {
  const { points, dock } = boatTrack(dug, OUTFLOW, DOCK);
  const cum = [0];
  for (let i = 1; i < points.length; i++)
    cum.push((cum[i - 1] as number) + dist(points[i - 1] as Pt, points[i] as Pt));
  const at = (s: number): Pt => {
    let j = 0;
    while (j < points.length - 2 && (cum[j + 1] as number) < s) j++;
    const [a, b] = [points[j] as Pt, points[j + 1] as Pt];
    const t = Math.min(1, Math.max(0, (s - (cum[j] as number)) / (dist(a, b) || 1)));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  };
  return { at, dockAt: cum[dock] as number, points, dock };
}

const CASES = [
  ['quay', 0],
  ['quay', 20],
  ['quay', 35],
  ['quay', 45],
  ['far', 0],
  ['far', 25],
  ['far', 50],
  ['far', 70],
] as const;

/** The angles at which the hull keeps off the quay and the lining (AC-15). */
const CLEAR = CASES.filter(([side, degrees]) => degrees <= (side === 'quay' ? 20 : 50));

const { length, pivot, rudderMax } = DEFAULT_CONFIG.boat;

describe('the boat’s track at the dock', () => {
  it('runs through the dock and on along the outflow', () => {
    const { points, dock } = measured(approachFrom('far', 60));
    expect(dist(points[dock] as Pt, DOCK.pos)).toBeLessThan(1e-6);
    expect(points[points.length - 1]).toEqual(OUTFLOW[OUTFLOW.length - 1]);
  });

  it('boat-and-completion AC-15: turns the boat with no jump in its heading', () => {
    for (const [side, degrees] of [...CASES, ['quay', 70], ['far', 110]] as const) {
      for (const short of [0, 2]) {
        const { at, dockAt } = measured(approachFrom(side, degrees, short));
        let last: Pt | null = null;
        for (let mid = dockAt - 16; mid < dockAt + 8; mid += 0.1) {
          const { dir } = poseOn(at, mid + length / 2, length, pivot);
          if (last) {
            const turned = Math.acos(Math.min(1, dir.x * last.x + dir.z * last.z));
            expect((turned * 180) / Math.PI, `${side} ${degrees}, short ${short}`).toBeLessThan(4);
          }
          last = dir;
        }
      }
    }
  });

  it('boat-and-completion AC-15: keeps the hull off the quay, its fenders and the lining', () => {
    const boat = new CargoBoat();
    const v = new THREE.Vector3();
    for (const [side, degrees] of CLEAR) {
      const { at, dockAt } = measured(approachFrom(side, degrees));
      // Wherever the rudder swings (AC-19).
      for (const over of [-1, 0, 1]) {
        boat.setRudder((over * rudderMax * Math.PI) / 180);
        for (let mid = dockAt - 16; mid < dockAt + 8; mid += 0.2) {
          const pose = poseOn(at, mid + length / 2, length, pivot);
          boat.place(pose.pt, 0, pose.dir, 0);
          boat.group.updateMatrixWorld(true);
          boat.group.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            const pos = (o.geometry as THREE.BufferGeometry).getAttribute('position');
            for (let k = 0; k < pos.count; k++) {
              v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
              // Downstream of the dock, and toward the quay.
              const along = v.x;
              const toQuay = v.x * SIDE.x + v.z * SIDE.z;
              // The fenders, the cap a little beyond them, and the outflow's stone.
              const clear =
                (Math.abs(along) > 2.9 || toQuay < 2.1) &&
                (Math.abs(along) > 3.65 || toQuay < 2.15) &&
                (along < 0 || Math.abs(toQuay) < 1.39);
              if (!clear)
                expect.fail(`${side} ${degrees}: ${along.toFixed(2)}, ${toQuay.toFixed(2)}`);
            }
          });
        }
      }
    }
  });
});
