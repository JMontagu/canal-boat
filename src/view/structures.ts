import * as THREE from 'three';
import { GATES } from '../core/lockGates';
import type { Pt } from '../core/heightmap';

import { getMaterials } from './materials';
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
    this.leftGate.position.set(-GATES.hinge, -0.3, GATES.along);
    this.rightGate.position.set(GATES.hinge, -0.3, GATES.along);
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

  /** The parts that move on their own. */
  get moving(): readonly THREE.Object3D[] {
    return [this.leftGate, this.rightGate];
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
    const a = this.open * GATES.swing;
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
