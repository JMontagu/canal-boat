import * as THREE from 'three';
import type { Pile } from '../core/canal';
import type { Site } from '../core/site';
import type { Pt } from '../core/heightmap';

import { getMaterials } from './materials';
import { brushedMaterial, sunlit } from './sunlit';
import type { Frame, View } from './view';

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * The canal lock at A, built in timber in the style of the 1700s: a planked chamber with capping
 * beams, mitre gates strapped in iron, and long balance beams. Stone flags run along both banks.
 * Click it to open or close. Local +z is the direction of flow.
 */
export class LockStructure implements View {
  readonly group = new THREE.Group();
  private readonly leftGate = new THREE.Group();
  private readonly rightGate = new THREE.Group();
  private open = 0;
  private openTarget = 0;
  private nudgeT = 1;
  private readonly home = new THREE.Vector3();

  constructor(pos: Pt, dir: Pt, level: number) {
    const m = getMaterials();
    this.group.position.set(pos.x, level, pos.z);
    this.group.rotation.y = Math.atan2(dir.x, dir.z);
    this.home.copy(this.group.position);
    const g = this.group;
    for (const side of [-1, 1]) {
      g.add(box(0.5, 1.9, 4.8, m.timber, side * 1.95, -0.25, 0));
      g.add(box(0.78, 0.16, 4.9, m.darkTimber, side * 1.95, 0.76, 0));
      g.add(box(1.1, 0.22, 5.8, m.stone, side * 2.95, 0, 0));
      for (const z of [-2, 0, 2]) g.add(box(0.2, 0.3, 0.2, m.iron, side * 1.95, 0.99, z));
    }
    g.add(box(3.4, 0.12, 4.6, m.darkTimber, 0, -1.05, 0));
    this.leftGate.position.set(-1.65, -0.3, 2.2);
    this.rightGate.position.set(1.65, -0.3, 2.2);
    for (const [gate, dirX] of [
      [this.leftGate, 1],
      [this.rightGate, -1],
    ] as Array<[THREE.Group, number]>) {
      gate.add(box(1.75, 1.5, 0.22, m.timber, dirX * 0.88, 0, 0));
      gate.add(box(1.8, 0.09, 0.27, m.iron, dirX * 0.88, 0.42, 0));
      gate.add(box(1.8, 0.09, 0.27, m.iron, dirX * 0.88, -0.38, 0));
      gate.add(box(1.85, 0.12, 0.3, m.darkTimber, dirX * 0.88, 0.8, 0));
      // The balance beam reaches back over the bank, so one person can swing the gate.
      gate.add(box(3.4, 0.2, 0.22, m.darkTimber, -dirX * 1.7, 0.9, 0));
    }
    g.add(this.leftGate, this.rightGate);
  }

  setOpen(open: boolean): void {
    this.openTarget = open ? 1 : 0;
  }

  /** A small shake that shows the lock can't be used right now. */
  nudge(): void {
    this.nudgeT = 0;
  }

  update({ dt }: Frame): void {
    const k = 1 - Math.exp(-dt * 1.6);
    this.open += (this.openTarget - this.open) * k;
    const a = this.open * 1.35;
    this.leftGate.rotation.y = -a;
    this.rightGate.rotation.y = a;
    if (this.nudgeT < 1) {
      this.nudgeT = Math.min(1, this.nudgeT + dt / 0.35);
      const s = Math.sin(this.nudgeT * Math.PI * 6) * (1 - this.nudgeT) * 0.12;
      this.group.position.set(this.home.x, this.home.y + s * 0.4, this.home.z);
    }
  }

  raycastTargets(): THREE.Object3D[] {
    return [this.group];
  }
}

/** A simple low-poly narrowboat. Origin is the bottom of the hull, the bow points to local +z. */
/** How far the boat's origin sits below the water's surface. */
export const BOAT_SINK = 0.13;
/** Largest bob up and down, and roll and pitch in radians, as `place` rocks the boat. */
export const BOAT_SWAY = { bob: 0.03, roll: 0.025, pitch: 0.015 };

export class BoatModel {
  readonly group = new THREE.Group();
  private readonly mats: THREE.MeshStandardMaterial[] = [];
  private readonly inner = new THREE.Group();

  constructor() {
    const mk = (color: string): THREE.MeshStandardMaterial => {
      const m = sunlit(
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.9,
          flatShading: true,
          transparent: true,
        }),
      );
      this.mats.push(m);
      return m;
    };
    const hullGeo = new THREE.BoxGeometry(1.2, 0.5, 3.2, 1, 1, 4);
    const p = hullGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      if (z > 0) p.setX(i, p.getX(i) * (1 - (z / 1.6) * 0.75));
      if (p.getY(i) < 0) p.setX(i, p.getX(i) * 0.82);
    }
    hullGeo.computeVertexNormals();
    const hull = new THREE.Mesh(hullGeo, mk('#35604f'));
    hull.position.y = 0.25;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 1.5), mk('#d9c9a3'));
    cabin.position.set(0, 0.76, -0.35);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.09, 1.65), mk('#a5392f'));
    roof.position.set(0, 1.07, -0.35);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.4, 6), mk('#2f2b28'));
    chimney.position.set(0, 1.3, 0.2);
    for (const m of [hull, cabin, roof, chimney]) {
      m.castShadow = true;
      this.inner.add(m);
    }
    this.group.add(this.inner);
  }

  setAlpha(a: number): void {
    for (const m of this.mats) m.opacity = a;
    this.group.visible = a > 0.01;
  }

  /** Place on the water at `at`, facing along `dir`, with a slow bob. */
  place(at: Pt, y: number, dir: Pt, time: number): void {
    this.group.position.set(at.x, y + Math.sin(time * 1.3) * BOAT_SWAY.bob, at.z);
    this.group.rotation.y = Math.atan2(dir.x, dir.z);
    this.inner.rotation.z = Math.sin(time * 0.9) * BOAT_SWAY.roll;
    this.inner.rotation.x = Math.sin(time * 1.1 + 1) * BOAT_SWAY.pitch;
  }
}

/** Decorative spoil piles, drawn as squashed soil mounds that slump in when they appear. */
export class PileField implements View {
  readonly mesh: THREE.InstancedMesh;
  private readonly born = new Map<Pile, number>();
  private readonly dummy = new THREE.Object3D();
  private static readonly MAX = 600;

  constructor(private readonly site: Site) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const mat = brushedMaterial({});
    this.mesh = new THREE.InstancedMesh(geo, mat, PileField.MAX);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  setSoil(color: string): void {
    (this.mesh.material as THREE.MeshStandardMaterial).color.set(color);
  }

  update({ time, cfg }: Frame): void {
    this.setSoil(cfg.look.soil);
    const piles = this.site.piles.items;
    const n = Math.min(piles.length, PileField.MAX);
    for (let i = 0; i < n; i++) {
      const p = piles[i] as Pile;
      let t0 = this.born.get(p);
      if (t0 === undefined) {
        t0 = time;
        this.born.set(p, t0);
      }
      const age = Math.min(1, (time - t0) / 0.45);
      const ease = 1 - Math.pow(1 - age, 3);
      const over = 1 + Math.sin(age * Math.PI) * 0.12;
      const y = this.site.hm.surfaceAt(p.x, p.z);
      this.dummy.position.set(p.x, y - p.height * 0.25, p.z);
      this.dummy.scale.set(
        p.radius * (0.5 + 0.5 * ease),
        p.height * ease * over,
        p.radius * (0.5 + 0.5 * ease),
      );
      this.dummy.rotation.y = (p.x * 13 + p.z * 7) % 6.28;
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.born.size > n + 200) {
      const live = new Set(piles);
      for (const k of this.born.keys()) if (!live.has(k)) this.born.delete(k);
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
