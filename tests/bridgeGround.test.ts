import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { laneAt, PINCH_EASE, pinchAt, shapeOver } from '../src/core/bridgeShape';
import { DEFAULT_CONFIG as cfg } from '../src/core/config';
import { edgeOf } from '../src/core/earthworks';
import { apronBank, apronCorners, bridgeApron } from '../src/view/bridgeApron';
import { createBridgeModel } from '../src/view/bridgeModel';
import { stoneMaterials } from '../src/view/bridgeTextures';

/** A finished bridge on level land, and what a ray straight down or along x meets. */
const shape = shapeOver({ halfSpan: 4.5, width: cfg.bridge.width }, cfg.bridge, cfg.towpath);
const model = createBridgeModel(shape, cfg, 'stone');
model.pose(1);
model.group.updateMatrixWorld(true);
const ray = new THREE.Raycaster();
const shown = (): THREE.Object3D[] => {
  const out: THREE.Object3D[] = [];
  model.group.traverseVisible((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
};
const topAt = (x: number, z: number): number => {
  ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObjects(shown(), false)[0]?.point.y ?? -Infinity;
};

const water = edgeOf(cfg.canal);
const trackOuter = water + cfg.towpath.verge + cfg.towpath.width;
const end = shape.width / 2 + PINCH_EASE;
const along = [-end + 0.3, -2.5, -shape.width / 2 - 0.2, 0, shape.width / 2 + 0.2, 2.5, end - 0.3];

describe('where the bridge meets the ground', () => {
  it('bridges AC-2: the road leaves the lane without a step and comes down under the ground', () => {
    // Land that dips toward one side, as it does beside the canal.
    const land = (x: number, z: number): number => 0.9 - 0.25 * Math.abs(z) + 0.02 * x;
    for (const k of [-1, 1] as const) {
      const x0 = shape.crown + k * 4.5;
      const rows = apronCorners(shape, k, land, cfg.path.width / 2);
      for (const [x, y] of rows[0]!) {
        expect(x).toBeCloseTo(x0);
        expect(y).toBeCloseTo(laneAt(shape, x0) + 0.01);
      }
      for (const [x, y, z] of rows.at(-1)!) expect(y).toBeLessThan(land(x, z));
    }
  });

  it('bridges AC-2: the road at each end faces up', () => {
    const road = bridgeApron(shape, () => 0, cfg.path.width / 2);
    road.updateMatrixWorld(true);
    for (const k of [-1, 1] as const) {
      ray.set(new THREE.Vector3(shape.crown + k * 5, 20, 0.1), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObjects(road.children, false).length).toBeGreaterThan(0);
    }
  });

  it('bridges AC-2: the end wall comes up exactly to the road, with no top of its own showing', () => {
    for (const k of [-1, 1] as const) {
      const x0 = shape.crown + k * 4.5;
      const road = laneAt(shape, x0) + 0.01;
      ray.set(new THREE.Vector3(x0 + k, road - 0.03, 0.2), new THREE.Vector3(-k, 0, 0));
      expect(ray.intersectObjects(shown(), false)[0]?.point.x).toBeCloseTo(x0);
      // Under the road just inside the end there is no second surface, as a wall's top would be.
      ray.set(new THREE.Vector3(x0 - k * 0.1, 20, 0.2), new THREE.Vector3(0, -1, 0));
      const under = ray.intersectObjects(shown(), false).slice(1);
      expect(under.filter((h) => h.point.y > road - 0.3)).toEqual([]);
    }
  });

  it('bridges AC-1: each face has a deep ring standing proud, and a parapet coursed with the deck', () => {
    for (const side of [-1, 1]) {
      const front = (x: number, y: number) => {
        ray.set(new THREE.Vector3(x, y, side * 10), new THREE.Vector3(0, 0, -side));
        return ray.intersectObjects(shown(), false)[0]!;
      };
      for (const a of [-0.3, 0, 0.3]) {
        const r = shape.radius + 0.28;
        const hit = front(shape.crown + r * Math.sin(a), shape.centre + r * Math.cos(a));
        expect(Math.abs(hit.point.z)).toBeGreaterThan(shape.width / 2 + 0.05);
      }
      for (const x of [shape.crown - 1.53, shape.crown + 1.53]) {
        const hit = front(x, laneAt(shape, x) + 0.5);
        expect(hit.uv!.y).toBeCloseTo(0.5, 1);
      }
    }
  });

  it('bridges AC-2: nothing under the road comes up through it, from one end to the other', () => {
    for (let x = shape.crown - 4.45; x < shape.crown + 4.45; x += 0.05)
      for (const z of [-0.8, 0, 0.8])
        expect(topAt(x, z), `x ${x.toFixed(2)}`).toBeLessThan(laneAt(shape, x) + 0.015);
  });

  it('bridges AC-1: no wedge or keystone is painted with the coping’s joints', () => {
    for (const side of [-1, 1])
      for (let a = -0.4; a <= 0.4; a += 0.02) {
        const r = shape.radius + 0.28;
        ray.set(
          new THREE.Vector3(
            shape.crown + r * Math.sin(a),
            shape.centre + r * Math.cos(a),
            side * 10,
          ),
          new THREE.Vector3(0, 0, -side),
        );
        const hit = ray.intersectObjects(shown(), false)[0]!;
        expect((hit.object as THREE.Mesh).material, `angle ${a.toFixed(2)}`).not.toBe(
          stoneMaterials().coping,
        );
      }
  });

  it('bridges AC-1: the road’s ends are two meshes, and a brick arch has no hidden second ring', () => {
    expect(bridgeApron(shape, () => 0, cfg.path.width / 2).children).toHaveLength(2);
    const brick = createBridgeModel(shape, cfg, 'brick');
    brick.pose(1);
    let triangles = 0;
    brick.group.traverseVisible((o) => {
      if (o instanceof THREE.Mesh) triangles += o.geometry.getAttribute('position').count / 3;
    });
    expect(triangles).toBeLessThan(12500);
  });

  it('bridges AC-2: the road’s sides bank down into the ground, with no upright face', () => {
    const land = (): number => 0.4;
    for (const k of [-1, 1] as const) {
      const rows = apronCorners(shape, k, land, cfg.path.width / 2);
      for (const j of [0, rows[0]!.length - 1]) {
        const feet = apronBank(rows, j, land);
        rows.forEach((row, i) => {
          // Behind the end pier, the first few rows, it keeps close in.
          if (i < 4) return;
          const [, y, z] = row[j]!;
          const foot = feet[i]!;
          expect(foot[1]).toBeLessThan(land());
          // No steeper than one down for one out.
          expect(Math.abs(foot[2]) - Math.abs(z)).toBeGreaterThanOrEqual(Math.max(0, y - land()));
        });
      }
    }
  });

  it('bridges AC-3: where the offside bank is built out over the water, none of the water shows through', () => {
    // The water lies just over the level, as far as the canal's own edge.
    const surface = 0.02;
    for (let z = -end + 0.05; z < end; z += 0.1) {
      const { offside } = pinchAt(shape, z, water, cfg.towpath);
      if (offside + water < 0.15) continue;
      for (let x = -water; x < offside - 0.05; x += 0.1) {
        ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(shown(), false)[0]!;
        const at = `x ${x.toFixed(2)} z ${z.toFixed(2)}`;
        expect(hit.point.y, at).toBeGreaterThan(surface + 0.02);
        const fade = (hit.object as THREE.Mesh).geometry.getAttribute('aFade');
        if (fade) expect(fade.getX(hit.face!.a), at).toBe(1);
      }
    }
  });

  it('bridges AC-4: the towpath side is covered from the ledge back over the old track', () => {
    // Within about 1.2 of the pinch's ends the ledge dips under the land, which is the surface there.
    for (const z of [-end + 1.4, ...along.slice(1, -1), end - 1.4]) {
      const { inner } = pinchAt(shape, z, water, cfg.towpath);
      for (let x = inner + 0.05; x <= trackOuter; x += 0.2)
        expect(topAt(x, z), `x ${x.toFixed(2)} z ${z.toFixed(2)}`).toBeGreaterThanOrEqual(
          cfg.towpath.height + 0.005,
        );
    }
  });

  it('bridges AC-4: the towpath is solid to its ends: no slot under its edge, no holes in it', () => {
    for (let z = -end + 0.02; z < end; z += 0.1) {
      const { inner, outer } = pinchAt(shape, z, water, cfg.towpath);
      for (const x of [inner + 0.03, (inner + outer) / 2]) {
        ray.set(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(shown(), false)[0]!;
        const fade = (hit.object as THREE.Mesh).geometry.getAttribute('aFade');
        if (fade) expect(fade.getX(hit.face!.a), `hole at z ${z.toFixed(2)}`).toBe(1);
      }
      // Looking in from the canal just under the edge meets the stonework there.
      const y = topAt(inner + 0.03, z) - 0.04;
      ray.set(new THREE.Vector3(inner - 0.6, y, z), new THREE.Vector3(1, 0, 0));
      const wall = ray.intersectObjects(shown(), false)[0];
      expect(wall?.point.x ?? Infinity, `slot at z ${z.toFixed(2)}`).toBeLessThan(inner + 0.15);
    }
  });

  it('bridges AC-3: the offside bank has no hanging edge: it slopes down into the land', () => {
    for (const z of [-2.5, 0, 2.5]) {
      const { offside } = pinchAt(shape, z, water, cfg.towpath);
      for (let x = -water - 0.4; x < offside - 0.05; x += 0.2)
        expect(topAt(x, z), `x ${x.toFixed(2)} z ${z}`).toBeGreaterThan(-0.2);
      // Its back edge is under the land's level.
      // Beside the bridge (under its deck there is the lane overhead).
      if (z !== 0) expect(topAt(-water - 0.74, z)).toBeLessThan(-0.05);
    }
    for (const z of [-end + 0.02, end - 0.02]) expect(topAt(-water - 0.5, z)).toBeLessThan(-0.3);
  });
});
