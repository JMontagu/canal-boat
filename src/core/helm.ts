import type { Config } from './config';
import { HINGE } from './hull';

/** How far back the rudder looks along the track, past what it looks ahead, so it moves smoothly. */
const SMOOTH = 1.5;
/** How finely the turn ahead is sampled. */
const SAMPLE = 0.25;

/**
 * How far over the rudder is, in radians, signed like the turn (positive as the heading
 * `atan2(x, z)` grows). `headingAt(x)` is the boat's heading when the point it turns about is `x`
 * along the track. The rudder answers the turn of that heading from `boat.rudderLead` ahead, so it
 * goes over before the boat turns and is back as it straightens. `last` is the farthest `x` the
 * track has a heading for.
 */
export function rudderAngle(
  headingAt: (x: number) => number,
  x: number,
  last: number,
  { length, rudderMax, rudderSwing, rudderLead }: Config['boat'],
  pivot: number,
): number {
  const from = -SMOOTH;
  const n = Math.max(1, Math.ceil((rudderLead - from) / SAMPLE));
  const step = (rudderLead - from) / n;
  let sum = 0;
  let weight = 0;
  let before = headingAt(Math.min(last, x + from));
  for (let i = 0; i < n; i++) {
    const u = x + from + (i + 1) * step;
    const after = headingAt(Math.min(last, u));
    // Nothing at either end of the window, so a kink in the line ramps in and out.
    const w = Math.sin((Math.PI * (i + 0.5)) / n) ** 2;
    sum += w * Math.atan2(Math.sin(after - before), Math.cos(after - before));
    weight += w * step;
    before = after;
  }
  const rate = sum / weight;
  const max = (rudderMax * Math.PI) / 180;
  if (max <= 0) return 0;
  // What would be true to life: the angle to the track of the hinge, aft of the pivot.
  const real = Math.atan((HINGE - pivot) * length * rate);
  return max * Math.tanh((rudderSwing * real) / max);
}
