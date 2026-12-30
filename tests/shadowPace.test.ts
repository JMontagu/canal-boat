import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ShadowPace } from '../src/view/shadowPace';

/** A scene of two boxes under the sun, and a camera that sees them. */
function setUp() {
  const scene = new THREE.Scene();
  const box = (x: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    m.position.x = x;
    m.castShadow = true;
    scene.add(m);
    return m;
  };
  const [a, b] = [box(0), box(3)];
  const sun = new THREE.DirectionalLight();
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 900);
  camera.position.z = 20;
  camera.updateMatrixWorld();
  const view = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  const pace = new ShadowPace();
  const due = (): boolean => {
    scene.updateMatrixWorld();
    return pace.due(scene, sun, view);
  };
  return { scene, sun, a, b, pace, due };
}

describe('look-and-feel AC-26: shadows are drawn again only when they have changed', () => {
  it('draws them once for a scene that stands still', () => {
    const { due } = setUp();
    expect([due(), due(), due()]).toEqual([true, false, false]);
  });

  it('draws them again when a caster moves, comes, goes, hides or changes shape', () => {
    const { scene, a, b, due } = setUp();
    due();
    a.position.x += 0.1;
    expect(due()).toBe(true);
    a.rotation.y += 0.1;
    expect(due()).toBe(true);
    b.visible = false;
    expect(due()).toBe(true);
    b.visible = true;
    expect(due()).toBe(true);
    b.geometry = new THREE.BoxGeometry(1, 2, 1);
    expect(due()).toBe(true);
    (b.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    expect(due()).toBe(true);
    b.geometry.setDrawRange(0, 6);
    expect(due()).toBe(true);
    scene.remove(b);
    expect(due()).toBe(true);
    expect(due()).toBe(false);
  });

  it('draws them again when the sun moves or the map is lost', () => {
    const { sun, pace, due } = setUp();
    due();
    sun.position.x += 1;
    expect(due()).toBe(true);
    pace.reset();
    expect(due()).toBe(true);
    expect(due()).toBe(false);
  });

  it('never lets slow movement add up to more than can be seen', () => {
    const { a, due } = setUp();
    due();
    let drawnAt = a.position.x;
    let drawn = 0;
    for (let i = 0; i < 200; i++) {
      a.position.x += 0.001;
      if (due()) {
        drawnAt = a.position.x;
        drawn++;
      }
      expect(Math.abs(a.position.x - drawnAt)).toBeLessThanOrEqual(0.0101);
    }
    expect(drawn).toBeGreaterThan(15);
    expect(drawn).toBeLessThan(25);
  });

  it('ignores what casts no shadow, and an instanced mesh put in another order', () => {
    const { scene, due } = setUp();
    const quiet = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const many = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4);
    many.castShadow = true;
    many.userData.castRevision = 1;
    scene.add(quiet, many);
    due();
    quiet.position.x += 5;
    many.instanceMatrix.needsUpdate = true;
    many.count = 2;
    expect(due()).toBe(false);
    many.userData.castRevision++;
    expect(due()).toBe(true);
  });

  it('waits for a crowd off screen, and draws it as it stands when it comes into view', () => {
    const { scene, due } = setUp();
    const geo = new THREE.BoxGeometry();
    const n = geo.getAttribute('position').count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4));
    const crowd = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
    const bone = new THREE.Bone();
    scene.add(bone, crowd);
    crowd.bind(new THREE.Skeleton([bone]));
    crowd.castShadow = true;
    crowd.boundingSphere = new THREE.Sphere(new THREE.Vector3(200, 0, 0), 2);
    due();
    bone.position.y = 1;
    expect(due()).toBe(false);
    crowd.boundingSphere.center.x = 0;
    expect(due()).toBe(true);
    expect(due()).toBe(false);
  });
});
