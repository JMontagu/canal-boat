import type { Heightmap } from './heightmap';

/** The lowest ground of the map: the land beyond it falls no lower than this. */
export function valleyFloor(hm: Heightmap): number {
  return hm.original.reduce((lo, v) => Math.min(lo, v), Infinity);
}

/**
 * The height of the land beyond the map at (x, z), from the map's original ground. On the map it
 * is the map's own height. Past an edge it joins the map's ground there exactly, with no step, and
 * then sinks smoothly toward the valley floor, `fall` units out, so it never rises into the camera
 * and runs level beneath the haze. Only the map's original ground is read, never its dug surface.
 */
export function outerHeight(
  hm: Heightmap,
  x: number,
  z: number,
  floor: number,
  fall: number,
): number {
  const H = hm.halfExtent;
  const cx = Math.min(H, Math.max(-H, x));
  const cz = Math.min(H, Math.max(-H, z));
  const base = hm.groundAt(cx, cz);
  const out = Math.abs(x - cx) + Math.abs(z - cz);
  return floor + (base - floor) * Math.exp(-out / Math.max(1e-9, fall));
}

/** The grid of the land beyond the map: positions and triangles, ready for one mesh. */
export interface OuterGrid {
  /** Each point's x, height and z, three numbers a point. */
  positions: Float32Array;
  /** Three points a triangle. */
  indices: Uint32Array;
}

/**
 * The ground beyond the map, out to `radius` from its centre, on a grid `spacing` apart. Its lines
 * run out from each edge of the map, which is itself a line, so the grid meets the map's edge
 * exactly. The cells touching each edge are stitched to the map's own points along it, so the join
 * has the map's heights at every point, and no step. Cells wholly on the map are left out.
 */
export function outerGrid(
  hm: Heightmap,
  radius: number,
  spacing: number,
  coarseFrom: number,
  fall: number,
  shape: (x: number, z: number, h: number) => number = (_x, _z, h) => h,
): OuterGrid {
  const H = hm.halfExtent;
  const fine = hm.spacing;
  const floor = valleyFloor(hm);
  const s = Math.max(fine, Math.round(spacing / fine) * fine);
  // The lines along one axis: out past the far edge, across the map from its near edge, and out
  // past the near one. Every line inside the map is on the map's own grid, so they all meet. Past
  // `coarseFrom` from the centre the grid is twice as coarse: the detail falls with the distance.
  const outward = (from: number, sign: 1 | -1): number[] => {
    const out: number[] = [];
    for (let p = from; Math.abs(p) < radius;) {
      p += sign * (Math.abs(p) < coarseFrom ? s : 2 * s);
      out.push(p);
    }
    return out;
  };
  const lines: number[] = [...outward(-H, -1).reverse()];
  for (let k = 0; -H + s * k < H; k++) lines.push(-H + s * k);
  lines.push(H);
  lines.push(...outward(H, 1));
  const n = lines.length;
  const at = (i: number) => lines[i] as number;

  const positions: number[] = [];
  const indices: number[] = [];
  const point = (x: number, z: number): number => {
    positions.push(x, shape(x, z, outerHeight(hm, x, z, floor, fall)), z);
    return positions.length / 3 - 1;
  };
  const grid = new Int32Array(n * n).fill(-1);
  const corner = (i: number, j: number): number => {
    const k = j * n + i;
    if (grid[k] === -1) grid[k] = point(at(i), at(j));
    return grid[k] as number;
  };
  // A grid point on the map's own edge. Each is shared by the two cells that meet it.
  const edgePoints = new Map<string, number>();
  const onEdge = (x: number, z: number): number => {
    const key = `${x},${z}`;
    let v = edgePoints.get(key);
    if (v === undefined) {
      v = point(x, z);
      edgePoints.set(key, v);
    }
    return v;
  };
  // Two triangles, each facing up as the terrain's do.
  const emit = (p: number, q: number, r: number): void => {
    const x = (v: number) => positions[v * 3] as number;
    const z = (v: number) => positions[v * 3 + 2] as number;
    const cross = (z(q) - z(p)) * (x(r) - x(p)) - (x(q) - x(p)) * (z(r) - z(p));
    if (cross < 0) indices.push(p, r, q);
    else indices.push(p, q, r);
  };
  // A cell touching a map edge from outside: its inner side lies on the map's edge, and its outer
  // side is the coarse line out. The fan runs from each coarse corner to the map's own points.
  const rim = (u0: number, u1: number, edge: number, outer: [number, number], across: boolean) => {
    const pt = (u: number, v: number): [number, number] => (across ? [v, u] : [u, v]);
    const A = outer[0];
    const B = outer[1];
    const fan: number[] = [];
    for (let k = 0; ; k++) {
      const u = Math.min(u1, u0 + k * fine);
      const [x, z] = pt(u, edge);
      fan.push(onEdge(x, z));
      if (u >= u1) break;
    }
    for (let j = 0; j + 1 < fan.length; j++) emit(A, fan[j] as number, fan[j + 1] as number);
    emit(A, fan[fan.length - 1] as number, B);
  };

  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const x0 = at(i);
      const x1 = at(i + 1);
      const z0 = at(j);
      const z1 = at(j + 1);
      const inX = x0 >= -H && x1 <= H;
      const inZ = z0 >= -H && z1 <= H;
      if (inX && inZ) continue;
      if (inX && z0 === H) rim(x0, x1, H, [corner(i, j + 1), corner(i + 1, j + 1)], false);
      else if (inX && z1 === -H) rim(x0, x1, -H, [corner(i, j), corner(i + 1, j)], false);
      else if (inZ && x0 === H) rim(z0, z1, H, [corner(i + 1, j), corner(i + 1, j + 1)], true);
      else if (inZ && x1 === -H) rim(z0, z1, -H, [corner(i, j), corner(i, j + 1)], true);
      else {
        const a = corner(i, j);
        const b = corner(i + 1, j);
        const c = corner(i, j + 1);
        const d = corner(i + 1, j + 1);
        emit(a, c, b);
        emit(b, c, d);
      }
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}
