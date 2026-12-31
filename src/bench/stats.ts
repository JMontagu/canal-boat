/** A frame is on time when it comes within this many milliseconds of the one before. */
export const ON_TIME_MS = 20;

/** Frames averaged together for the typical cost: Safari's clock ticks only once a millisecond. */
export const BLOCK = 10;

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? (v[m] as number) : ((v[m - 1] as number) + (v[m] as number)) / 2;
}

/** The share of frames that were on time, from 0 to 1, given the time from each to the next. */
export function onTime(intervals: readonly number[]): number {
  if (intervals.length === 0) return NaN;
  return intervals.filter((ms) => ms <= ON_TIME_MS).length / intervals.length;
}

export interface Cost {
  /** What a frame usually takes, in milliseconds. */
  typical: number;
  /** What the slowest frame takes. */
  slowest: number;
}

/**
 * The cost of a frame, from several passes over the same frames. Each frame counts as the median
 * of its passes, so a pause that only one pass had (the browser's own work) is left out, while a
 * frame that is slow every time still shows.
 */
export function frameCost(passes: readonly (readonly number[])[]): Cost {
  const count = Math.min(...passes.map((p) => p.length));
  const frames = Array.from({ length: count }, (_, i) => median(passes.map((p) => p[i] as number)));
  const blocks: number[] = [];
  for (const p of passes) {
    for (let i = 0; i + BLOCK <= p.length; i += BLOCK) {
      blocks.push(p.slice(i, i + BLOCK).reduce((a, b) => a + b, 0) / BLOCK);
    }
  }
  return {
    typical: median(blocks.length > 0 ? blocks : frames),
    slowest: Math.max(...frames),
  };
}
