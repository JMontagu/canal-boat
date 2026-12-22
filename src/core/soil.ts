/**
 * Where the ground is steep enough to show bare soil, by its flatness: the upward part of its
 * normal, 1 on level ground. At or below `bare` the terrain is all soil; at or above `grass` it is
 * all grass; in between it blends. The terrain's shader and the grass both read this, so a tuft
 * never stands on soil.
 */
export const SOIL_FLATNESS = { bare: 0.62, grass: 0.82 } as const;

/** The flatness of ground with this slope (rise over run). */
export const flatnessOf = (slope: number): number => 1 / Math.hypot(1, slope);

/** The slope (rise over run) of ground with this flatness. */
export const slopeOf = (flatness: number): number => Math.sqrt(1 / (flatness * flatness) - 1);
