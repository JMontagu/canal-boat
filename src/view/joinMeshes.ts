import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Every mesh in `parts`, as it stands, joined into one mesh for each material and way of
 * shadowing, in the space of `root`, which holds them all. The parts themselves are left alone.
 */
export function joined(root: THREE.Object3D, parts: readonly THREE.Object3D[]): THREE.Mesh[] {
  root.updateWorldMatrix(true, true);
  const back = root.matrixWorld.clone().invert();
  const kinds = new Map<string, { like: THREE.Mesh; geos: THREE.BufferGeometry[] }>();
  const take = (o: THREE.Object3D): void => {
    if (!(o instanceof THREE.Mesh)) return;
    const own = o.geometry as THREE.BufferGeometry;
    const geo = own.index ? own.toNonIndexed() : own.clone();
    geo.applyMatrix4(back.clone().multiply(o.matrixWorld));
    const key = `${(o.material as THREE.Material).uuid} ${o.castShadow} ${o.receiveShadow}`;
    const kind = kinds.get(key) ?? { like: o, geos: [] as THREE.BufferGeometry[] };
    kind.geos.push(geo);
    kinds.set(key, kind);
  };
  for (const part of parts) part.traverse(take);
  return [...kinds.values()].map(({ like, geos }) => {
    const m = new THREE.Mesh(
      mergeGeometries(geos) as THREE.BufferGeometry,
      like.material as THREE.Material,
    );
    m.castShadow = like.castShadow;
    m.receiveShadow = like.receiveShadow;
    for (const g of geos) g.dispose();
    return m;
  });
}

/**
 * Replace everything in `root` by a mesh for each material, so a building or a lock of many small
 * parts costs a few draw calls. Each of `moving`, a child of `root` that moves on its own, is
 * joined by itself and stays; so does anything in `keep`, untouched.
 */
export function joinInPlace(
  root: THREE.Object3D,
  moving: readonly THREE.Object3D[] = [],
  keep: readonly THREE.Object3D[] = [],
): void {
  const still = root.children.filter((c) => !moving.includes(c) && !keep.includes(c));
  const meshes = joined(root, still);
  for (const part of still) {
    part.removeFromParent();
    part.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
  root.add(...meshes);
  for (const part of moving) joinInPlace(part);
}
