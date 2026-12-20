/** Longest game step, in seconds. At 20 fps or faster each frame is a single step. */
export const MAX_STEP = 0.05;
/**
 * Most game time one frame can carry, in seconds. Anything beyond it (a hidden tab, a long stall)
 * is dropped, so the water, boat and crew never jump. The game keeps real time down to 2 fps.
 */
export const MAX_FRAME = 0.5;

/**
 * Splits a frame's real elapsed time into equal game steps no longer than `maxStep`, so the game
 * runs in real time whatever the frame rate. Time beyond `maxFrame` is dropped.
 */
export function frameSteps(
  elapsed: number,
  maxStep = MAX_STEP,
  maxFrame = MAX_FRAME,
): { count: number; dt: number } {
  const total = Math.min(Number.isFinite(elapsed) ? Math.max(elapsed, 0) : 0, maxFrame);
  if (total <= 0) return { count: 0, dt: 0 };
  const count = Math.max(1, Math.ceil(total / maxStep - 1e-9));
  return { count, dt: total / count };
}
