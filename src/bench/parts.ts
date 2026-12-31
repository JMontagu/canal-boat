import { median } from './stats';
import { HeldView, type Stage, type ViewName } from './views';

/** A method whose time is counted under a name. */
export interface Timed {
  name: string;
  on: object;
  key: string;
}

/** Milliseconds by part. */
type Times = Map<string, number>;

/** Where a view's frames went: each phase the game was in, and the frame slowest in every pass. */
export interface PartsReport {
  view: ViewName;
  typical: number;
  slowest: { frame: number; ms: number; parts: Times };
  phases: Array<{ phase: string; frames: number; parts: Times }>;
}

/** Time in none of the parts. */
const REST = 'the rest';
/** Passes over the same frames. The first makes everything for the first time, and is left out. */
const PASSES = 4;
const SETTLE = 20;
/** Frames run together before the browser gets a turn. */
const BATCH = 10;
/** Parts under this many milliseconds are left off the list. */
const LEAST = 0.05;

/**
 * Splits a frame's time between parts. A part called by another counts for itself alone, so the
 * parts add up to the frame.
 */
export class PartTimer {
  private readonly stack: string[] = [];
  private times: Times = new Map();
  private mark = 0;

  constructor(private readonly now: () => number = () => performance.now()) {}

  /** Count the time in these methods from here on, whenever a frame is timed. */
  watch(parts: readonly Timed[]): void {
    for (const { name, on, key } of parts) {
      const host = on as Record<string, unknown>;
      const method = host[key];
      if (typeof method !== 'function') throw new Error(`bench: ${name} has no ${key}`);
      host[key] = this.wrap(name, method as (...a: unknown[]) => unknown);
    }
  }

  /** Run one frame, and say how long each part of it took. */
  time(frame: () => void): Times {
    this.times = new Map();
    this.mark = this.now();
    this.stack.push(REST);
    try {
      frame();
      this.tick();
    } finally {
      this.stack.length = 0;
    }
    return this.times;
  }

  private wrap(name: string, method: (...a: unknown[]) => unknown): (...a: unknown[]) => unknown {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const timer = this;
    return function (this: unknown, ...args: unknown[]): unknown {
      if (timer.stack.length === 0) return method.apply(this, args);
      timer.tick();
      timer.stack.push(name);
      try {
        return method.apply(this, args);
      } finally {
        timer.tick();
        timer.stack.pop();
      }
    };
  }

  /** Give the time since the last tick to the part that is running. */
  private tick(): void {
    const now = this.now();
    const part = this.stack.at(-1) as string;
    this.times.set(part, (this.times.get(part) ?? 0) + now - this.mark);
    this.mark = now;
  }
}

const total = (times: Times): number => [...times.values()].reduce((a, b) => a + b, 0);

/** Put several frames' times together, each part's as `join` makes of them. */
function together(all: readonly Times[], join: (values: number[]) => number): Times {
  const names = new Set(all.flatMap((t) => [...t.keys()]));
  return new Map([...names].map((n) => [n, join(all.map((t) => t.get(n) ?? 0))]));
}

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

/** The report on several passes over the same frames, each frame with the phase it was in. */
export function partsReport(
  view: ViewName,
  passes: ReadonlyArray<ReadonlyArray<{ phase: string; parts: Times }>>,
): PartsReport {
  const all = passes.flat();
  // As in `frameCost`, a pause that only one pass had is not the frame's own.
  const usual = (passes[0] ?? []).map((_, i) => {
    const same = passes.map((p) => (p[i] as { parts: Times }).parts);
    return { ms: median(same.map(total)), same };
  });
  let frame = 0;
  usual.forEach((u, i) => (frame = u.ms > (usual[frame]?.ms ?? 0) ? i : frame));
  const phases = [...new Set(all.map((f) => f.phase))].map((phase) => {
    const frames = all.filter((f) => f.phase === phase).map((f) => f.parts);
    return { phase, frames: frames.length, parts: together(frames, mean) };
  });
  const worst = usual[frame];
  return {
    view,
    typical: median(all.map((f) => total(f.parts))),
    slowest: { frame, ms: worst?.ms ?? NaN, parts: together(worst?.same ?? [], median) },
    phases,
  };
}

function list(times: Times, least = LEAST): string {
  return [...times]
    .filter(([, ms]) => ms >= least)
    .sort((a, b) => b[1] - a[1])
    .map(([name, ms]) => `${ms.toFixed(1).padStart(8)}  ${name}`)
    .join('\n');
}

/** The report as plain text, in milliseconds. */
export function partsText(r: PartsReport): string {
  return [
    `${r.view}: typical ${r.typical.toFixed(1)} ms, slowest ${r.slowest.ms.toFixed(1)} ms`,
    ...r.phases.map((p) => `\n${p.phase}, ${p.frames} frames, ms a frame:\n${list(p.parts)}`),
    `\nslowest frame (${r.slowest.frame}):\n${list(r.slowest.parts, 0.5)}`,
  ].join('\n');
}

/** Time the parts of one view's frames. `rest` gives the browser a turn. */
export async function measureParts(
  stage: Stage,
  view: ViewName,
  frames: number,
  timer: PartTimer,
  finish: () => void,
  rest: (pass: number) => Promise<void>,
): Promise<PartsReport> {
  const held = new HeldView(stage, view);
  const passes: Array<Array<{ phase: string; parts: Times }>> = [];
  for (let p = 0; p < PASSES; p++) {
    await rest(p);
    held.rewind(SETTLE);
    finish();
    const pass: Array<{ phase: string; parts: Times }> = [];
    for (let i = 0; i < frames; i++) {
      if (i % BATCH === 0) await rest(p);
      const { phase } = stage.game;
      const parts = timer.time(() => held.frame());
      pass.push({ phase, parts });
      // Left out of the frame's own time, but not waited for in the next frame's either.
      finish();
    }
    if (p > 0) passes.push(pass);
  }
  return partsReport(view, passes);
}
