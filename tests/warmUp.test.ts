import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { warmUp } from '../src/view/warmUp';
import { World } from '../src/view/world';
import { makeGame } from './helpers';

/** Warm up a map's scene, noting how many meshes the renderer was shown. */
function warmed(village: boolean) {
  const { game, cfg } = makeGame(7, (c) => void (c.path.enabled = village));
  const scene = new THREE.Scene();
  const world = new World(scene, game, cfg);
  world.update(1 / 60, 0, 0);
  const meshes = (): THREE.Object3D[] => {
    const all: THREE.Object3D[] = [];
    scene.traverse((o) => void all.push(o));
    return all;
  };
  const before = meshes();
  const compiled: THREE.Object3D[][] = [];
  const renderer = {
    compile: () => {
      compiled.push(meshes());
      return new Set<THREE.Material>();
    },
    initTexture: () => {},
  };
  warmUp(renderer, scene, new THREE.PerspectiveCamera(), game, cfg);
  return { before, after: meshes(), compiled };
}

describe('Warming up under the loading screen', () => {
  it('look-and-feel AC-25, AC-26: readies a bridge before the first is built, and leaves the scene as it was', () => {
    const { before, after, compiled } = warmed(true);
    expect(compiled).toHaveLength(1);
    expect(compiled[0]!.length).toBeGreaterThan(before.length);
    expect(after).toEqual(before);
  });

  it('look-and-feel AC-25: readies no bridge on a map that has none', () => {
    const { before, compiled } = warmed(false);
    expect(compiled[0]).toHaveLength(before.length);
  });
});
