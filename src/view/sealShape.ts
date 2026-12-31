/**
 * The shape of the wax seal, in units of its radius: a lumpy dollop when blank, and once pressed
 * a flat face inside a squeezed-out rim, embossed with a crossed spade and pick.
 */

/** How far out the wax's edge is at angle `a`: a dollop, not a disc. */
export const edgeAt = (a: number): number =>
  1 + 0.05 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a + 4) + 0.015 * Math.sin(11 * a);

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Distance from (x, y) to the segment from (ax, ay) to (bx, by). */
function segment(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

/** Turn (x, y) by `a`. */
const turned = (x: number, y: number, a: number): [number, number] => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];

/** A spade standing upright, +y up: a T grip, a shaft and a square blade with a rounded mouth. */
function spade(x: number, y: number): number {
  const grip = segment(x, y, -0.11, 0.48, 0.11, 0.48) - 0.042;
  const shaft = segment(x, y, 0, 0.46, 0, -0.1) - 0.042;
  const w = 0.14 - 0.035 * smooth(-0.3, -0.5, y);
  const blade = Math.max(Math.abs(x) - w, y + 0.1, -0.46 - y);
  return Math.min(grip, shaft, blade);
}

/** A pick standing upright: a shaft and a curved head tapering to two points. */
function pick(x: number, y: number): number {
  const shaft = segment(x, y, 0, 0.36, 0, -0.5) - 0.042;
  const along = Math.min(1, Math.abs(x) / 0.34);
  const curve = 0.4 - 0.17 * along * along;
  const head = Math.max(Math.abs(y - curve) - 0.075 * (1 - 0.75 * along), Math.abs(x) - 0.34);
  return Math.min(shaft, head);
}

/** How raised the stamp is at (x, y), from 0 to 1, +y to the top of the stamp. */
export function emblemAt(x: number, y: number): number {
  const d = Math.min(spade(...turned(x, y, 0.72)), pick(...turned(x, y, -0.72)));
  return 1 - smooth(-0.015, 0.02, d);
}

/** A blank dollop's height at `rho` of the way to its edge, at angle `a`. */
export function blankHeight(rho: number, a: number): number {
  const dome = 0.46 * Math.sqrt(Math.max(0, 1 - rho ** 3));
  return dome + 0.02 * Math.sin(4 * a + 2) * rho * rho * (1 - rho) * 6;
}

/** A pressed seal's height there, without the emblem: a flat face and a rim around it. */
export function pressedHeight(rho: number): number {
  const face = 0.23;
  const rim = 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, (1 - rho) / 0.34)));
  return rho < 0.66 ? face : Math.max(rim, face * (1 - smooth(0.66, 0.8, rho)));
}

/** How far the emblem stands off the face. */
export const EMBOSS = 0.1;
