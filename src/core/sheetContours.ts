import type { HeightAt } from './groundShape';

/**
 * Contours are drawn this far above their height, on the map and on the sheet alike, so round a
 * level pad at that height the line runs smoothly up the first of the slope instead of breaking
 * off at the pad's edge.
 */
export const CONTOUR_LIFT = 0.04;

/** Near the map the sheet's contours are traced on the map's own grid, so the two meet. */
const FINE_BAND = 8;
/** Further out they are traced this coarsely: the haze takes the detail. */
const COARSE = 4;

export interface ContourArea {
  /** The map runs from -half to half, and is left blank. */
  half: number;
  /** The map's grid spacing. */
  spacing: number;
  /** The sheet runs from -extent to extent. */
  extent: number;
  /** The height between one contour and the next. */
  interval: number;
}

/**
 * The grid's lines along either axis: the map's own out to a little past its edges, then coarse
 * ones out to the sheet's far edge.
 */
function gridLines({ half, spacing, extent }: ContourArea): number[] {
  const band = Math.ceil(FINE_BAND / spacing);
  const n = Math.round((2 * half) / spacing);
  const lines: number[] = [];
  for (let i = -band; i <= n + band; i++) lines.push(-half + i * spacing);
  for (let d = (lines[lines.length - 1] as number) + COARSE; d < extent; d += COARSE) {
    lines.push(d);
    lines.unshift(-d);
  }
  lines.push(extent);
  lines.unshift(-extent);
  return lines;
}

/** Contour lines over the sheet, outside the map, as segments `x0, z0, x1, z1`. */
export function sheetContours(heightAt: HeightAt, area: ContourArea): Float32Array {
  const { half, interval } = area;
  const lines = gridLines(area);
  const n = lines.length;
  const heights = new Float32Array(n * n).fill(NaN);
  // The map stores its heights as single floats, so the sheet rounds its own the same way.
  const at = (ix: number, iz: number): number => {
    const i = iz * n + ix;
    if (Number.isNaN(heights[i] as number)) {
      heights[i] = heightAt(lines[ix] as number, lines[iz] as number);
    }
    return heights[i] as number;
  };
  const inside = half + 1e-6;
  const out: number[] = [];
  const found: number[] = [];
  for (let iz = 0; iz < n - 1; iz++) {
    const z0 = lines[iz] as number;
    const z1 = lines[iz + 1] as number;
    for (let ix = 0; ix < n - 1; ix++) {
      const x0 = lines[ix] as number;
      const x1 = lines[ix + 1] as number;
      if (x0 >= -inside && x1 <= inside && z0 >= -inside && z1 <= inside) continue;
      // Corners in order round the cell, and where each is.
      const h = [at(ix, iz), at(ix + 1, iz), at(ix + 1, iz + 1), at(ix, iz + 1)] as const;
      const px = [x0, x1, x1, x0];
      const pz = [z0, z0, z1, z1];
      const lo = Math.min(...h);
      const hi = Math.max(...h);
      for (let k = Math.ceil((lo - CONTOUR_LIFT) / interval); ; k++) {
        const level = k * interval + CONTOUR_LIFT;
        if (level > hi) break;
        found.length = 0;
        for (let e = 0; e < 4; e++) {
          const f = (e + 1) % 4;
          const a = h[e] as number;
          const b = h[f] as number;
          if (a < level === b < level) continue;
          const t = (level - a) / (b - a);
          found.push(
            (px[e] as number) + ((px[f] as number) - (px[e] as number)) * t,
            (pz[e] as number) + ((pz[f] as number) - (pz[e] as number)) * t,
          );
        }
        // A saddle crosses all four sides, and is joined two and two.
        out.push(...found);
      }
    }
  }
  return new Float32Array(out);
}
