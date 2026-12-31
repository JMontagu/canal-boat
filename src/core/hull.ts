import type { BoatPose } from './boatPose';
import type { Pt } from './heightmap';

/** Where the rudder is hung, as a fraction of the boat's length from the bow. */
export const HINGE = 5.6 / 6;

/**
 * The hull's outline seen from above, as (how far from the bow, how wide) fractions of its length
 * and beam: full amidships, rounding in to each post, the rudder behind.
 */
const PROFILE: ReadonlyArray<[number, number]> = [
  [0, 0.13],
  [0.05, 0.68],
  [0.1, 0.88],
  [0.2, 1],
  [0.783, 1],
  [0.85, 0.9],
  [0.9, 0.68],
  [0.933, 0.13],
  [1, 0.13],
];

/** How wide the hull is `u` of the way from the bow, as a fraction of the beam. */
export const widthAt = (u: number): number => {
  const i = PROFILE.findIndex(([at]) => at >= u);
  if (i <= 0) return (PROFILE[0] as [number, number])[1];
  const [u0, w0] = PROFILE[i - 1] as [number, number];
  const [u1, w1] = PROFILE[i] as [number, number];
  return w0 + ((w1 - w0) * (u - u0)) / (u1 - u0);
};

/** How far apart the outline's points are, at most, as a fraction of the length. */
const STEP = 0.04;

/** (from the bow, half-width) of each point down one side. */
const SIDE: ReadonlyArray<[number, number]> = [
  ...new Set([
    ...PROFILE.map(([u]) => u),
    ...Array.from({ length: Math.ceil(1 / STEP) }, (_, i) => i * STEP),
  ]),
].map((u) => [u, widthAt(u)]);

/** Points round the hull as it lies in `pose`, `length` long and `beam` wide. */
export function hullOutline({ pt, dir }: BoatPose, length: number, beam: number): Pt[] {
  return SIDE.flatMap(([u, w]) => {
    const fore = (0.5 - u) * length;
    const x = pt.x + dir.x * fore;
    const z = pt.z + dir.z * fore;
    const out = (w * beam) / 2;
    return [
      { x: x + dir.z * out, z: z - dir.x * out },
      { x: x - dir.z * out, z: z + dir.x * out },
    ];
  });
}
