import * as THREE from 'three';

/** One cross-section of a wall: where its two faces stand, and its foot and top. */
export interface WallSlice {
  x: number;
  out: number;
  in: number;
  y0: number;
  y1: number;
}

/** Map a texture over `geo` by the way each face looks, so courses run level on every side. */
export function projectUv(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index) geo.computeVertexNormals();
  else flatNormals(geo);
  const p = geo.getAttribute('position').array;
  const n = geo.getAttribute('normal').array;
  const uv = new Float32Array((p.length / 3) * 2);
  for (let i = 0, k = 0; k < p.length; i += 2, k += 3) {
    const nx = Math.abs(n[k] as number);
    const ny = Math.abs(n[k + 1] as number);
    const nz = Math.abs(n[k + 2] as number);
    const flat = ny > nx && ny > nz;
    uv[i] = (flat || nz >= nx ? p[k] : p[k + 2]) as number;
    uv[i + 1] = (flat ? p[k + 2] : p[k + 1]) as number;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * Three.js's `computeVertexNormals` for triangles that share no corners, to the same numbers, but
 * read straight from the arrays: a bridge has thousands of faces.
 */
export function flatNormals(geo: THREE.BufferGeometry): void {
  const p = geo.getAttribute('position').array as Float32Array;
  const out = new Float32Array(p.length);
  const at = (i: number): number => p[i] as number;
  for (let i = 0; i + 8 < p.length; i += 9) {
    const cx = at(i + 6) - at(i + 3);
    const cy = at(i + 7) - at(i + 4);
    const cz = at(i + 8) - at(i + 5);
    const ax = at(i) - at(i + 3);
    const ay = at(i + 1) - at(i + 4);
    const az = at(i + 2) - at(i + 5);
    // Held as 32-bit floats in between, as Three.js does, so that the rounding is the same.
    const x = Math.fround(cy * az - cz * ay);
    const y = Math.fround(cz * ax - cx * az);
    const z = Math.fround(cx * ay - cy * ax);
    const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    for (let c = 0; c < 9; c += 3) {
      out[i + c] = x * k;
      out[i + c + 1] = y * k;
      out[i + c + 2] = z * k;
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

function geometry(pos: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return projectUv(geo);
}

/** Two triangles for the corners a, b, c, d, going round. */
function quad(pos: number[], a: number[], b: number[], c: number[], d: number[]): void {
  pos.push(...a, ...b, ...c, ...a, ...c, ...d);
}

/**
 * A wall through `slices`, in order along x: both faces, its top and foot, and its two ends.
 * Slices where the wall has no height are left open.
 */
export function wallGeometry(slices: readonly WallSlice[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const corners = (s: WallSlice) => ({
    a: [s.x, s.y0, s.out],
    b: [s.x, s.y1, s.out],
    c: [s.x, s.y1, s.in],
    d: [s.x, s.y0, s.in],
  });
  const solid = (s: WallSlice): boolean => s.y1 - s.y0 > 1e-3;
  slices.forEach((s, i) => {
    const t = slices[i + 1];
    const p = corners(s);
    const prev = slices[i - 1];
    if (solid(s) && (!prev || !solid(prev))) quad(pos, p.a, p.b, p.c, p.d);
    if (!t || (!solid(s) && !solid(t))) {
      if (solid(s)) quad(pos, p.d, p.c, p.b, p.a);
      return;
    }
    const q = corners(t);
    quad(pos, p.a, q.a, q.b, p.b);
    quad(pos, p.d, p.c, q.c, q.d);
    quad(pos, p.b, q.b, q.c, p.c);
    quad(pos, p.a, p.d, q.d, q.a);
  });
  // A wall whose outer face looks toward -z is wound the other way, to keep its faces outward.
  const first = slices[0];
  if (first && first.out < first.in) {
    for (let i = 0; i < pos.length; i += 9) {
      const b = pos.slice(i + 3, i + 6);
      pos.splice(i + 3, 6, ...pos.slice(i + 6, i + 9), ...b);
    }
  }
  return geometry(pos);
}

/** A level surface between `left` and `right`, both in order along the way it runs, facing up. */
export function ribbonGeometry(
  left: ReadonlyArray<readonly [number, number, number]>,
  right: ReadonlyArray<readonly [number, number, number]>,
): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < left.length - 1; i++) {
    quad(
      pos,
      [...(left[i] as readonly number[])],
      [...(left[i + 1] as readonly number[])],
      [...(right[i + 1] as readonly number[])],
      [...(right[i] as readonly number[])],
    );
  }
  const geo = geometry(pos);
  const normal = geo.getAttribute('normal');
  let up = 0;
  for (let i = 0; i < normal.count; i++) up += normal.getY(i);
  // Wound the other way it would face the ground, and shade itself.
  return up < -1e-6 ? ribbonGeometry(right, left) : geo;
}

/** A timber `thick` square from (`x0`, `y0`) to (`x1`, `y1`), at `z`. */
export function beam(
  [x0, y0]: readonly [number, number],
  [x1, y1]: readonly [number, number],
  z: number,
  thick: number,
  mat: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), thick, thick);
  const m = mesh(geo, mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
  m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  return m;
}

/** The longest stone laid: what two or three men could set on the frame. */
const STONE = 0.7;
const JOINT = 0.015;

/**
 * How a course `depth` long is made up of stones, as [middle, length] along z. `odd` courses start
 * with a half stone, so no joint runs from one course into the next.
 */
export function courseStones(
  depth: number,
  odd: boolean,
  longest = STONE,
): Array<[number, number]> {
  const count = Math.ceil(depth / longest);
  const each = depth / count;
  const cuts = [-depth / 2];
  for (let z = -depth / 2 + (odd ? each / 2 : each); z < depth / 2 - 0.01; z += each) cuts.push(z);
  cuts.push(depth / 2);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i] as number;
    return [(start + end) / 2, end - start - JOINT];
  });
}

/** A ring sector about (`cx`, `cy`), from angle `a0` to `a1` off the upright, `depth` along z. */
export function sectorGeometry(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  depth: number,
): THREE.BufferGeometry {
  const at = (r: number, a: number): [number, number] => [
    cx + r * Math.sin(a),
    cy + r * Math.cos(a),
  ];
  const shape = new THREE.Shape();
  const steps = Math.max(1, Math.ceil((a1 - a0) / 0.08));
  const angle = (i: number): number => a0 + ((a1 - a0) * i) / steps;
  shape.moveTo(...at(r0, a0));
  for (let i = 0; i <= steps; i++) shape.lineTo(...at(r1, angle(i)));
  for (let i = steps; i >= 0; i--) shape.lineTo(...at(r0, angle(i)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return projectUv(geo);
}

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function block(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  mat: THREE.Material,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).toNonIndexed();
  geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return mesh(projectUv(geo), mat);
}
