import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flatSite } from '../src/studio/flatSite';
import { CAMERAS } from '../src/studio/stage';
import { SUBJECTS, subject } from '../src/studio/subjects';
import { frame } from './helpers';

describe('look-dev studio', () => {
  it('builds every subject with the game’s views, on flat ground, with something to frame', () => {
    expect(new Set(SUBJECTS.map((s) => s.id)).size).toBe(SUBJECTS.length);
    for (const s of SUBJECTS) {
      const scene = s.build();
      for (const v of scene.views) v.update(frame());
      let meshes = 0;
      scene.group.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes++;
      });
      expect(meshes, s.id).toBeGreaterThan(0);
      expect(scene.focus.radius, s.id).toBeGreaterThan(0);
      expect(subject(s.id)).toBe(s);
    }
  });

  it('stands things on dead flat ground at height 0', () => {
    const site = flatSite({ trees: [{ x: 3, z: -2, seed: 1 }] });
    expect(site.hm.groundAt(3, -2)).toBe(0);
    expect(site.hm.groundAt(-20, 25)).toBe(0);
    expect(site.map.trees).toHaveLength(1);
    expect(site.path.length).toBe(0);
  });

  it('points every camera at the subject', () => {
    const cam = new THREE.PerspectiveCamera(45, 1, 0.05, 900);
    const focus = { center: new THREE.Vector3(1, 2, 3), radius: 4 };
    for (const c of CAMERAS) {
      c.place(cam, focus);
      cam.updateMatrixWorld();
      const ahead = new THREE.Vector3();
      cam.getWorldDirection(ahead);
      const toFocus = focus.center.clone().sub(cam.position).normalize();
      expect(ahead.dot(toFocus), c.id).toBeGreaterThan(0.999);
    }
  });
});
