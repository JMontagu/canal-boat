import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Pt } from '../core/heightmap';
import type { Village } from '../core/mapgen';
import { mulberry32 } from '../core/noise';
import { sunlit } from './sunlit';

export type PersonKind = 'gentleman' | 'lady' | 'labourer' | 'child' | 'bargee';

export interface PersonStyle {
  kind: PersonKind;
  coat: string;
  accent: string;
  skin?: string;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string): THREE.MeshStandardMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = sunlit(new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }));
    matCache.set(color, m);
  }
  return m;
}

/**
 * A small low-poly person in the dress of the 1700s: tricorn hats and long coats for the
 * gentlemen, bonnets and skirts for the ladies, a flat cap for the labourers.
 */
export class Person {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly head = new THREE.Group();
  readonly arms: THREE.Group[] = [];
  private readonly phase: number;
  /** Height of a person, which the tests measure. */
  readonly height: number;

  constructor(
    readonly style: PersonStyle,
    seed: number,
  ) {
    const rand = mulberry32(seed);
    this.phase = rand() * 6.28;
    const skin = style.skin ?? '#e2b89a';
    const child = style.kind === 'child';
    const lady = style.kind === 'lady';
    const parts = new THREE.Group();

    if (lady) {
      const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.72, 8), mat(style.coat));
      skirt.position.y = 0.36;
      const bodice = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 0.3, 8),
        mat(style.accent),
      );
      bodice.position.y = 0.87;
      parts.add(skirt, bodice);
    } else {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.06, 0.4, 5),
          mat(style.accent),
        );
        leg.position.set(s * 0.08, 0.2, 0);
        parts.add(leg);
      }
      const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.7, 8), mat(style.coat));
      coat.position.y = 0.72;
      parts.add(coat);
    }
    const shoulders = lady ? 0.98 : 1.0;
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.19, shoulders, 0);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.4, 5), mat(style.coat));
      limb.position.y = -0.2;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4), mat(skin));
      hand.position.y = -0.42;
      arm.add(limb, hand);
      this.arms.push(arm);
      parts.add(arm);
    }
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(skin));
    this.head.add(face);
    if (style.kind === 'gentleman') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 3), mat('#1f1b19'));
      brim.position.y = 0.13;
      brim.rotation.y = Math.PI / 6;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.12, 8), mat('#1f1b19'));
      crown.position.y = 0.2;
      this.head.add(brim, crown);
    } else if (lady) {
      const bonnet = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
        mat('#efe6d2'),
      );
      bonnet.position.y = 0.03;
      bonnet.rotation.x = -0.25;
      this.head.add(bonnet);
    } else {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, 0.08, 8),
        mat(style.accent),
      );
      cap.position.y = 0.13;
      this.head.add(cap);
    }
    this.head.position.y = 1.2;
    parts.add(this.head);
    parts.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    this.body.add(parts);
    this.group.add(this.body);
    const scale = child ? 0.62 : 0.92 + rand() * 0.14;
    this.group.scale.setScalar(scale);
    this.height = 1.36 * scale;
  }

  /** Face the point (x, z), given in the same space as the person's own position. */
  lookAt(x: number, z: number): void {
    this.group.rotation.y = Math.atan2(x - this.group.position.x, z - this.group.position.z);
  }

  update(time: number, celebrating: boolean): void {
    const t = time + this.phase;
    this.body.position.y = celebrating ? Math.abs(Math.sin(t * 5)) * 0.14 : 0;
    this.body.rotation.z = Math.sin(t * 1.2) * (celebrating ? 0.06 : 0.025);
    this.head.rotation.y = Math.sin(t * 0.6) * 0.45;
    this.head.rotation.x = celebrating ? -0.25 : Math.sin(t * 0.4) * 0.06;
    const [l, r] = this.arms as [THREE.Group, THREE.Group];
    if (celebrating) {
      // Both arms up, waving.
      l.rotation.z = -(2.5 + Math.sin(t * 9) * 0.35);
      r.rotation.z = 2.5 + Math.sin(t * 9 + 1) * 0.35;
    } else {
      l.rotation.z = -0.12 - Math.sin(t * 0.9) * 0.04;
      r.rotation.z = 0.12 + Math.sin(t * 0.9 + 1) * 0.04;
    }
  }
}

/** How far each moving part of a person reaches from its joint: body, head and arms. */
const PART_REACH = [1.4, 0.35, 0.5, 0.5];

let folkMaterial: THREE.MeshStandardMaterial | null = null;
/** One cloth for a whole crowd, coloured by its vertices. */
function folk(): THREE.MeshStandardMaterial {
  folkMaterial ??= sunlit(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
  );
  return folkMaterial;
}

export class Crowd {
  readonly group = new THREE.Group();
  readonly people: Person[] = [];

  /**
   * Draw everyone added so far as one mesh, in place of a mesh for every hat and arm. Each
   * person's body, head and arms are its bones, so people move as they did.
   */
  join(): this {
    this.group.updateMatrixWorld(true);
    const bones: THREE.Object3D[] = [];
    const geos: THREE.BufferGeometry[] = [];
    const bounds = new THREE.Box3();
    const at = new THREE.Matrix4();
    const color = new THREE.Color();
    for (const p of this.people) {
      const parts = [p.body, p.head, ...p.arms];
      const meshes: THREE.Mesh[] = [];
      p.group.traverse((o) => {
        if (o instanceof THREE.Mesh) meshes.push(o);
      });
      for (const m of meshes) {
        let part: THREE.Object3D = m;
        while (!parts.includes(part as THREE.Group)) part = part.parent as THREE.Object3D;
        const own = m.geometry as THREE.BufferGeometry;
        const geo = own.index ? own.toNonIndexed() : own.clone();
        geo.applyMatrix4(at.copy(part.matrixWorld).invert().multiply(m.matrixWorld));
        const n = (geo.getAttribute('position') as THREE.BufferAttribute).count;
        color.copy((m.material as THREE.MeshStandardMaterial).color);
        const bone = bones.length + parts.indexOf(part as THREE.Group);
        const colors = new Float32Array(n * 3);
        const index = new Uint16Array(n * 4);
        const weight = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          color.toArray(colors, i * 3);
          index[i * 4] = bone;
          weight[i * 4] = 1;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
        geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
        geos.push(geo);
        m.removeFromParent();
        own.dispose();
      }
      bones.push(...parts);
      // Room for a hop and raised arms.
      const { x, y, z } = p.group.position;
      bounds.expandByPoint(new THREE.Vector3(x - 1, y, z - 1));
      bounds.expandByPoint(new THREE.Vector3(x + 1, y + 2, z + 1));
    }
    const mesh = new THREE.SkinnedMesh(mergeGeometries(geos) as THREE.BufferGeometry, folk());
    for (const g of geos) g.dispose();
    // Any object can be a bone: the skeleton only reads where each one stands.
    const skeleton = new THREE.Skeleton(
      bones as THREE.Bone[],
      bones.map(() => new THREE.Matrix4()),
    );
    this.group.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    mesh.castShadow = true;
    mesh.userData.boneReach = this.people.flatMap(() => PART_REACH);
    this.mesh = mesh;
    return this;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.skeleton.dispose();
  }

  private mesh: THREE.SkinnedMesh | null = null;

  add(p: Person, x: number, y: number, z: number): Person {
    p.group.position.set(x, y, z);
    this.people.push(p);
    this.group.add(p.group);
    return p;
  }

  update(time: number, celebrating: boolean): void {
    for (const p of this.people) p.update(time, celebrating);
  }
}

/** How far from the canal's centre line the quay's edge is. */
export const quayEdge = (halfWidth: number): number => halfWidth + 1.05;

const DOCK_FOLK: PersonStyle[] = [
  { kind: 'gentleman', coat: '#4a5d7a', accent: '#d8cdb4' },
  { kind: 'lady', coat: '#8a3f46', accent: '#d9c9a0' },
  { kind: 'labourer', coat: '#7a6a4f', accent: '#4a3d30' },
  { kind: 'child', coat: '#9a8a52', accent: '#4a3d30' },
  { kind: 'gentleman', coat: '#5a4a3a', accent: '#c9bfa6' },
  { kind: 'lady', coat: '#4f6f5a', accent: '#e2d9bf' },
];

/**
 * A small crowd on the quay, waiting for the boat. They face the canal and cheer when it docks.
 * The position and direction are the dock's, the same as the quay they stand on.
 */
export function createDockCrowd(
  pos: Pt,
  dir: Pt,
  level: number,
  halfWidth: number,
  side: 1 | -1 = 1,
): Crowd {
  const crowd = new Crowd();
  crowd.group.position.set(pos.x, level, pos.z);
  crowd.group.rotation.y = Math.atan2(dir.x, dir.z);
  const edge = quayEdge(halfWidth);
  const spots: Array<[number, number]> = [
    [0.95, -2.0],
    [1.05, -0.5],
    [0.95, 1.1],
    [2.0, -1.2],
    [2.1, 0.4],
    [1.0, 2.3],
  ];
  DOCK_FOLK.forEach((style, i) => {
    const [lat, z] = spots[i] as [number, number];
    const p = crowd.add(new Person(style, 100 + i * 7), side * (edge + lat), 0.46, z);
    // Face the water, a little upstream where the boat comes from.
    p.lookAt(0, z - 3);
  });
  return crowd;
}

const VILLAGE_FOLK: PersonStyle[] = [
  { kind: 'lady', coat: '#6f4f7a', accent: '#d9c9a0' },
  { kind: 'labourer', coat: '#6a5a45', accent: '#3d342b' },
  { kind: 'gentleman', coat: '#3f5a45', accent: '#cfc4a8' },
  { kind: 'child', coat: '#8a4f3f', accent: '#3d342b' },
];

/** A few villagers standing about on the green. */
export function createVillagers(v: Village): Crowd {
  const crowd = new Crowd();
  const rand = mulberry32(v.houses[0]?.seed ?? 1);
  VILLAGE_FOLK.forEach((style, i) => {
    const a = (i / VILLAGE_FOLK.length) * Math.PI * 2 + rand();
    const r = 1.6 + rand() * 1.0;
    const x = v.center.x + Math.cos(a) * r;
    const z = v.center.z + Math.sin(a) * r;
    const p = crowd.add(new Person(style, 300 + i), x, v.level, z);
    p.lookAt(v.center.x + Math.cos(a + 2.4) * 1.4, v.center.z + Math.sin(a + 2.4) * 1.4);
  });
  return crowd;
}
