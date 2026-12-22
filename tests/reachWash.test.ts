import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { steerStep } from '../src/core/steering';
import { ReachWash } from '../src/view/reachWash';
import { frame } from './helpers';

const hold = { end: { x: 0, z: 0 }, heading: { x: 0, z: -1 } };
const uniform = (w: ReachWash, name: string): unknown =>
  (w.material.uniforms[name] as THREE.IUniform).value;

describe('ReachWash', () => {
  it('survey AC-17: fades in while the end is held and out once it is let go', () => {
    const w = new ReachWash(new THREE.PlaneGeometry(10, 10));
    const fade = DEFAULT_CONFIG.survey.reachFade;
    w.update(frame({ dt: 0.1 }));
    expect(w.mesh.visible).toBe(false);
    w.hold = hold;
    w.update(frame({ dt: fade / 2 }));
    expect(w.amount).toBeCloseTo(0.5);
    expect(w.mesh.visible).toBe(true);
    w.update(frame({ dt: fade }));
    expect(w.amount).toBe(1);
    // Let go: it fades out where it was, and is gone after the fade time.
    w.hold = null;
    w.update(frame({ dt: fade / 4 }));
    expect(w.amount).toBeCloseTo(0.75);
    expect(w.mesh.visible).toBe(true);
    expect((uniform(w, 'uEnd') as THREE.Vector2).toArray()).toEqual([0, 0]);
    w.update(frame({ dt: fade }));
    expect(w.amount).toBe(0);
    expect(w.mesh.visible).toBe(false);
  });

  it('survey AC-17: washes exactly the land the line can reach', () => {
    const w = new ReachWash(new THREE.PlaneGeometry(10, 10));
    w.hold = hold;
    w.update(frame({ dt: 1 }));
    const R = DEFAULT_CONFIG.canal.minRadius;
    const behind = { x: 0, z: 1 };
    for (let x = -20; x <= 20; x += 1.5) {
      for (let z = -20; z <= 20; z += 1.5) {
        const p = { x, z };
        expect(w.covers(p, R)).toBe(steerStep(hold.end, behind, p, R, 0.5) !== null);
      }
    }
    expect(w.covers({ x: 0, z: -10 }, R)).toBe(true);
    expect(w.covers({ x: 0, z: 3 }, R)).toBe(false);
    expect(w.covers({ x: R, z: -R * 0.5 }, R)).toBe(false);
  });

  it('follows the opacity, fade and turning radius settings live', () => {
    const w = new ReachWash(new THREE.PlaneGeometry(10, 10));
    w.hold = hold;
    const cfg = cloneConfig(DEFAULT_CONFIG);
    cfg.survey.reachFade = 0;
    cfg.survey.reachWash = 0.3;
    cfg.canal.minRadius = 8;
    w.update(frame({ cfg }));
    expect(w.amount).toBe(1);
    expect(uniform(w, 'uWash')).toBe(0.3);
    expect(uniform(w, 'uRadius')).toBe(8);
    cfg.survey.reachWash = 0.9;
    w.update(frame({ cfg }));
    expect(uniform(w, 'uWash')).toBe(0.9);
  });
});
