import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BEAM_HEIGHT, GoalMarker, MOTE_COUNT } from '../src/view/goal';

const alpha = (m: THREE.Mesh): number =>
  (m.material as THREE.ShaderMaterial).uniforms.uAlpha!.value as number;

describe('GoalMarker', () => {
  const at = { x: 50, y: 6, z: 3 };

  it('stands a tall column of light at the dock until the canal is joined', () => {
    const g = new GoalMarker();
    g.update(at, false, false, 1);
    expect(g.group.position.toArray()).toEqual([50, 6, 3]);
    expect(g.beam.visible).toBe(true);
    expect(g.core.visible).toBe(true);
    g.group.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g.beam);
    expect(b.min.y).toBeCloseTo(6);
    expect(b.max.y).toBeCloseTo(6 + BEAM_HEIGHT);
    expect(BEAM_HEIGHT).toBeGreaterThanOrEqual(12);
  });

  it('glows with additive light that never writes depth, so it shimmers over the scene', () => {
    const g = new GoalMarker();
    for (const m of [g.beam, g.core, g.glow, g.motes]) {
      const mat = m.material as THREE.ShaderMaterial;
      expect(mat.blending).toBe(THREE.AdditiveBlending);
      expect(mat.depthWrite).toBe(false);
      expect(mat.transparent).toBe(true);
    }
  });

  it('puts the column out and keeps a warm glow and sparkles once the canal is joined', () => {
    const g = new GoalMarker();
    g.update(at, false, false, 1);
    const open = alpha(g.glow);
    g.update(at, true, false, 1);
    expect(g.beam.visible).toBe(false);
    expect(g.core.visible).toBe(false);
    expect(g.glow.visible).toBe(true);
    expect(g.motes.visible).toBe(true);
    expect(alpha(g.glow)).toBeLessThan(open);
    const u = (g.motes.material as THREE.ShaderMaterial).uniforms;
    expect(u.uRise!.value as number).toBeLessThan(6);
  });

  it('brightens and widens when the survey is snapped onto the dock', () => {
    const g = new GoalMarker();
    g.update(at, false, false, 1);
    const calm = [alpha(g.beam), alpha(g.core), alpha(g.glow), g.glow.scale.x];
    g.update(at, false, true, 1);
    expect(alpha(g.beam)).toBeGreaterThan(calm[0] as number);
    expect(alpha(g.core)).toBeGreaterThan(calm[1] as number);
    expect(alpha(g.glow)).toBeGreaterThan(calm[2] as number);
    expect(g.glow.scale.x).toBeGreaterThan(calm[3] as number);
  });

  it('animates with time, and spreads its sparkles around the column', () => {
    const g = new GoalMarker();
    g.update(at, false, false, 2.5);
    for (const m of [g.beam, g.core, g.glow, g.motes]) {
      expect((m.material as THREE.ShaderMaterial).uniforms.uTime!.value).toBe(2.5);
    }
    const seeds = g.motes.geometry.getAttribute('aSeed') as THREE.BufferAttribute;
    expect(seeds.count).toBe(MOTE_COUNT);
    expect(new Set(Array.from(seeds.array)).size).toBe(MOTE_COUNT);
  });

  it('has shaders that name only the uniforms it sets', () => {
    const g = new GoalMarker();
    for (const m of [g.beam, g.core, g.glow, g.motes]) {
      const mat = m.material as THREE.ShaderMaterial;
      for (const name of Object.keys(mat.uniforms)) {
        expect(`${mat.vertexShader}${mat.fragmentShader}`).toContain(name);
      }
    }
  });
});
