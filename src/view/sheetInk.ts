import * as THREE from 'three';
import type { Pt } from '../core/heightmap';
import type { Hill, TreeMark } from '../core/surveySheet';

/**
 * Flat ink for the survey sheet: triangles lying on the plane y = 0, gathered as positions and
 * turned into one geometry, so each kind of drawing is one draw call.
 */
export class Ink {
  private readonly pos: number[] = [];

  /** A triangle, wound to face up whichever way its corners are given. */
  triangle(a: Pt, b: Pt, c: Pt): void {
    const up = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0;
    const [p, q] = up ? [b, c] : [c, b];
    this.pos.push(a.x, 0, a.z, p.x, 0, p.z, q.x, 0, q.z);
  }

  /** A stroke from `a` to `b`, `wa` wide at one end and `wb` at the other. */
  line(a: Pt, b: Pt, wa: number, wb = wa): void {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 1e-6) return;
    const nx = -(b.z - a.z) / len / 2;
    const nz = (b.x - a.x) / len / 2;
    const at = (p: Pt, w: number): Pt => ({ x: p.x + nx * w, z: p.z + nz * w });
    this.triangle(at(a, wa), at(a, -wa), at(b, wb));
    this.triangle(at(a, -wa), at(b, -wb), at(b, wb));
  }

  /** A line `offset` to one side of the straight line from `a` to `b`. */
  beside(a: Pt, b: Pt, offset: number, width: number): void {
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const dx = (-(b.z - a.z) / len) * offset;
    const dz = ((b.x - a.x) / len) * offset;
    this.line({ x: a.x + dx, z: a.z + dz }, { x: b.x + dx, z: b.z + dz }, width);
  }

  geometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.computeBoundingSphere();
    return geo;
  }
}

const CANOPY_SIDES = 8;

/**
 * A tree as an old plan marks one: a little round head on a stroke of trunk, drawn standing
 * toward the north, with a short shadow on the ground beside it.
 */
export function treeMark(ink: Ink, tree: TreeMark): void {
  const { x, z, size: s } = tree;
  const centre = { x, z: z - 0.85 * s };
  const rim = (i: number): Pt => {
    const a = (i / CANOPY_SIDES) * Math.PI * 2;
    // Scalloped, and a little wider than tall.
    const r = s * (i % 2 === 0 ? 0.72 : 0.6);
    return { x: centre.x + Math.cos(a) * r, z: centre.z + Math.sin(a) * r * 0.85 };
  };
  for (let i = 0; i < CANOPY_SIDES; i++) {
    // Heavier below and to the east, where the shade is.
    const a = ((i + 0.5) / CANOPY_SIDES) * Math.PI * 2;
    const weight = s * (0.12 + 0.11 * Math.max(0, Math.cos(a - 0.9)));
    ink.line(rim(i), rim(i + 1), weight);
  }
  ink.line({ x, z: z - 0.35 * s }, { x, z: z + 0.15 * s }, 0.16 * s);
  ink.line({ x, z: z + 0.15 * s }, { x: x + 1.1 * s, z: z + 0.15 * s }, 0.12 * s, 0.02 * s);
}

/** A hill's hachures: strokes heavy at the top and fine at the foot. */
export function hillMarks(ink: Ink, hill: Hill): void {
  for (const { top, foot } of hill.strokes) ink.line(top, foot, 0.42, 0.06);
}
