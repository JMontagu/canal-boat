import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cloneConfig, DEFAULT_CONFIG } from '../src/core/config';
import { cloudShade, CloudShade } from '../src/view/cloudShade';
import { OuterLand } from '../src/view/outerLand';
import { World } from '../src/view/world';
import { makeGame } from './helpers';

const look = (over: Partial<typeof DEFAULT_CONFIG.look> = {}) => ({
  ...DEFAULT_CONFIG.look,
  ...over,
});
const spots = Array.from({ length: 400 }, (_, i) => ({
  x: (i % 20) * 8 - 80,
  z: Math.floor(i / 20) * 8 - 80,
}));

describe('CloudShade', () => {
  it('look-and-feel AC-17: drifts steadily at cloudSpeed, whatever the frame rate', () => {
    const start = new CloudShade();
    start.update(0, look());
    const fast = new CloudShade();
    const slow = new CloudShade();
    for (let i = 0; i < 600; i++) fast.update(1 / 60, look({ cloudSpeed: 2 }));
    for (let i = 0; i < 40; i++) slow.update(1 / 4, look({ cloudSpeed: 2 }));
    const moved = fast.uniforms.uCloudOffset.value.clone().sub(start.uniforms.uCloudOffset.value);
    expect(moved.length()).toBeCloseTo(20, 1);
    for (const p of spots) {
      expect(fast.at(p.x, p.z)).toBeCloseTo(slow.at(p.x, p.z), 4);
      // What was here has moved downwind.
      expect(fast.at(p.x - moved.x, p.z - moved.y)).toBeCloseTo(start.at(p.x, p.z), 4);
    }
  });

  it('look-and-feel AC-17: stops where it is at speed 0, and is gone at shade 0', () => {
    const c = new CloudShade();
    c.update(5, look());
    const held = spots.map((p) => c.at(p.x, p.z));
    c.update(10, look({ cloudSpeed: 0 }));
    expect(spots.map((p) => c.at(p.x, p.z))).toEqual(held);
    c.update(1, look({ cloudShade: 0 }));
    for (const p of spots) expect(c.at(p.x, p.z)).toBe(0);
  });

  it('leaves sunlit land between broad patches of shade', () => {
    const c = new CloudShade();
    c.update(0, look());
    const shade = spots.map((p) => c.at(p.x, p.z));
    expect(Math.max(...shade)).toBeGreaterThan(0.4 * DEFAULT_CONFIG.look.cloudShade);
    const sunny = shade.filter((s) => s < 0.02).length / shade.length;
    expect(sunny).toBeGreaterThan(0.3);
    expect(sunny).toBeLessThan(0.9);
  });

  it('falls on everything the sun lights in the world', () => {
    const { game } = makeGame(7, (c) => {
      c.nature.treeDensity = 1;
      c.nature.flowerDensity = 1;
      c.path.enabled = true;
    });
    const scene = new THREE.Scene();
    new World(scene, game, cloneConfig(DEFAULT_CONFIG));
    const missed: string[] = [];
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const m of [o.material].flat() as THREE.Material[])
        if (
          (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshLambertMaterial) &&
          !m.userData.sunlit
        )
          missed.push(`${o.name || o.geometry.type} ${m.color.getHexString()}`);
    });
    expect([...new Set(missed)]).toEqual([]);
  });
});

describe('the cloud shade beyond the map', () => {
  it('look-and-feel AC-32: cloud shade drifts over the land beyond the map as over the map', () => {
    const { game, cfg } = makeGame(7);
    const land = new OuterLand(game.site.map);
    land.update({ dt: 0, time: 0, gameTime: 0, contourAlpha: 0, cfg });
    const lit: THREE.Material[] = [];
    land.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial))
        lit.push(m);
    });
    // The ground, the woods' leaves and bark, and the painted hills: all three are lit land.
    expect(lit.length).toBeGreaterThanOrEqual(3);
    for (const mat of lit) {
      const shader = {
        uniforms: {} as Record<string, unknown>,
        vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
        fragmentShader:
          '#include <common>\n#include <color_fragment>\n#include <normal_fragment_begin>',
      };
      mat.onBeforeCompile(shader as never, {} as THREE.WebGLRenderer);
      expect(shader.uniforms.uCloudOffset).toBe(cloudShade.uniforms.uCloudOffset);
      expect(shader.uniforms.uCloudShade).toBe(cloudShade.uniforms.uCloudShade);
    }
    land.dispose();
  });
});
