import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { generateMap } from '../src/core/mapgen';
import { joinInPlace } from '../src/view/joinMeshes';
import { createDockCrowd } from '../src/view/people';
import { LockStructure } from '../src/view/structures';
import { createVillage } from '../src/view/village';

/**
 * A number to two decimals. The parts are laid out in round numbers, so it is moved off them first:
 * otherwise the last bit of a sum would decide which way a half rounds.
 */
const near = (x: number): string => String(Math.round((x + 0.00137) * 100));

/** Every triangle corner in `root`, in world space and by material, in no order. */
function corners(root: THREE.Object3D): string[] {
  root.updateMatrixWorld(true);
  const out: string[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry) as THREE.BufferGeometry;
    const pos = geo.getAttribute('position');
    const normal = geo.getAttribute('normal');
    turn.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      const at = [...v.toArray(), ...n.toArray()].map(near);
      out.push(`${(o.material as THREE.Material).uuid} ${o.castShadow} ${o.receiveShadow} ${at}`);
    }
  });
  return out.sort();
}

const meshCount = (root: THREE.Object3D): number => {
  let n = 0;
  root.traverse((o) => o instanceof THREE.Mesh && n++);
  return n;
};

/** How many corners of `a` have no match in `b`. */
function unmatched(a: string[], b: string[]): number {
  const left = new Map<string, number>();
  for (const c of b) left.set(c, (left.get(c) ?? 0) + 1);
  return a.filter((c) => {
    const n = left.get(c) ?? 0;
    left.set(c, n - 1);
    return n <= 0;
  }).length;
}

describe('look-and-feel AC-26: joined meshes draw what their parts did', () => {
  it('keeps every corner, material and shadow of the village, in far fewer meshes', () => {
    const village = createVillage(generateMap(7, 65).village);
    const before = corners(village);
    const parts = meshCount(village);
    joinInPlace(village);
    const after = corners(village);
    expect(after).toHaveLength(before.length);
    expect(unmatched(before, after)).toBe(0);
    expect(parts).toBeGreaterThan(100);
    expect(meshCount(village)).toBeLessThan(20);
  });

  it('leaves the lock gates free to swing', () => {
    const make = (): LockStructure => new LockStructure({ x: 3, z: 4 }, { x: 0.6, z: 0.8 }, 6);
    const whole = make();
    const parts = make();
    joinInPlace(whole.group, whole.moving);
    const frame = { dt: 5, time: 0, gameTime: 0, contourAlpha: 0 } as never;
    for (const lock of [whole, parts]) {
      lock.setOpen(true);
      lock.update(frame);
    }
    const [a, b] = [corners(whole.group), corners(parts.group)];
    expect(a).toHaveLength(b.length);
    expect(unmatched(b, a)).toBe(0);
    expect(meshCount(whole.group)).toBeLessThan(meshCount(parts.group));
  });

  it('draws a crowd as one mesh that moves as its people did', () => {
    const map = generateMap(7, 65);
    const make = () => createDockCrowd(map.dock.pos, map.dock.dir, map.H, 1.25);
    const parts = make();
    const crowd = make().join();
    expect(meshCount(crowd.group)).toBe(1);
    const mesh = crowd.group.children.find((c) => c instanceof THREE.SkinnedMesh);
    if (!(mesh instanceof THREE.SkinnedMesh)) throw new Error('no crowd mesh');
    const sorted = (list: THREE.Vector3[]): string[] =>
      list.map((v) => v.toArray().map(near).join()).sort();
    for (const [time, cheering] of [
      [1.3, false],
      [2.9, true],
    ] as const) {
      const want: THREE.Vector3[] = [];
      parts.update(time, cheering);
      parts.group.updateMatrixWorld(true);
      parts.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
        const pos = geo.getAttribute('position');
        for (let i = 0; i < pos.count; i++)
          want.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      });
      crowd.update(time, cheering);
      crowd.group.updateMatrixWorld(true);
      mesh.skeleton.update();
      const got: THREE.Vector3[] = [];
      const sphere = (mesh.boundingSphere as THREE.Sphere).clone().applyMatrix4(mesh.matrixWorld);
      for (let i = 0; i < mesh.geometry.getAttribute('position').count; i++) {
        const v = mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
        expect(sphere.containsPoint(v)).toBe(true);
        got.push(v);
      }
      const [a, b] = [sorted(got), sorted(want)];
      expect(a).toHaveLength(b.length);
      expect(unmatched(b, a)).toBe(0);
    }
  });
});
