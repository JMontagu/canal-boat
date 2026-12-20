import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { HoverShimmer } from '../src/view/shimmer';
import { frame } from './helpers';

function thing(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 'red' });
  for (let i = 0; i < 3; i++) g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  const inner = new THREE.Group();
  inner.add(new THREE.Mesh(new THREE.SphereGeometry(1), mat));
  g.add(inner);
  return g;
}

describe('HoverShimmer', () => {
  it('adds a thin shell over every mesh, hidden until the object is hovered', () => {
    const t = thing();
    const s = new HoverShimmer([t]);
    expect(s.shells).toHaveLength(4);
    expect(s.shells.every((x) => !x.visible)).toBe(true);
    expect(s.amount).toBe(0);
    const meshes = t.children.filter((c) => c instanceof THREE.Mesh) as THREE.Mesh[];
    for (const m of meshes) {
      expect(m.children).toHaveLength(1);
      expect((m.children[0] as THREE.Mesh).geometry).toBe(m.geometry);
    }
  });

  it('leaves the object itself alone: no shadow, no change of colour or material', () => {
    const t = thing();
    const mats = t.children.map((c) => (c as THREE.Mesh).material);
    const s = new HoverShimmer([t]);
    s.hovered = true;
    for (let i = 0; i < 60; i++) s.update(frame({ dt: 1 / 60, time: i / 60 }));
    expect(t.children.map((c) => (c as THREE.Mesh).material)).toEqual(mats);
    for (const sh of s.shells) {
      expect(sh.castShadow).toBe(false);
      expect(sh.receiveShadow).toBe(false);
    }
  });

  it('is a very light glow: additive, writing no depth, and faint at its strongest', () => {
    const s = new HoverShimmer([thing()]);
    expect(s.material.blending).toBe(THREE.AdditiveBlending);
    expect(s.material.depthWrite).toBe(false);
    expect(s.material.transparent).toBe(true);
    expect(s.material.fragmentShader).toContain('* 0.7');
    expect(s.material.fragmentShader).toContain('rim');
  });

  it('fades in when hovered and out again when not', () => {
    const s = new HoverShimmer([thing()]);
    s.hovered = true;
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      s.update(frame({ dt: 1 / 60, time: i / 60 }));
      seen.push(s.amount);
    }
    for (let i = 1; i < seen.length; i++)
      expect(seen[i] as number).toBeGreaterThanOrEqual(seen[i - 1] as number);
    expect(s.amount).toBeGreaterThan(0.9);
    expect(s.shells.every((x) => x.visible)).toBe(true);
    expect(s.material.uniforms.uAmount!.value).toBeCloseTo(s.amount);
    s.hovered = false;
    for (let i = 0; i < 120; i++) s.update(frame({ dt: 1 / 60, time: i / 60 }));
    expect(s.amount).toBe(0);
    expect(s.shells.every((x) => !x.visible)).toBe(true);
  });

  it('skips parts that cannot take a shell: instanced meshes and shader materials', () => {
    const g = new THREE.Group();
    g.add(new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial()));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    expect(new HoverShimmer([g]).shells).toHaveLength(1);
  });

  it('can be taken away again', () => {
    const t = thing();
    const s = new HoverShimmer([t]);
    s.dispose();
    for (const m of t.children.filter((c) => c instanceof THREE.Mesh))
      expect(m.children).toHaveLength(0);
  });
});
