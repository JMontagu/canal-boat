import { frameCost, median, onTime, type Cost } from './stats';
import { HeldView, VIEW_NAMES, type Stage, type ViewName } from './views';

/** What was measured in one view. Times are in milliseconds. */
export interface ViewResult extends Cost {
  view: ViewName;
  /** The share of frames on time in play, from 0 to 1. */
  onTime: number;
  /** The usual time from one frame to the next in play. */
  interval: number;
  /** The part of a typical frame spent before the graphics chip is waited for. */
  cpu: number;
  /** Draw calls and triangles in the last frame, shadows included. */
  calls: number;
  triangles: number;
}

/** What the bench needs of the renderer. */
export interface Gauge {
  /** Wait until everything drawn so far is really finished. */
  finish(): void;
  /** The last frame's draw calls and triangles. */
  counts(): { calls: number; triangles: number };
}

/** Passes over the same frames, so one pass's pause doesn't count. */
const PASSES = 3;
/** Frames drawn before measuring, so shaders and buffers are ready. */
const SETTLE = 20;
/** Frames run together before the browser gets a turn. */
const BATCH = 10;
/** Paced frames for each frame measured unpaced: play is watched for longer. */
const PACED = 5;

const rest = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const nextFrame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));

/** Draw `frames` frames as the browser asks for them: the time from each to the next. */
async function paced(view: HeldView, frames: number): Promise<number[]> {
  const gaps: number[] = [];
  let last = await nextFrame();
  view.frame();
  for (let i = 0; i < frames; i++) {
    const now = await nextFrame();
    gaps.push(now - last);
    last = now;
    view.frame();
  }
  return gaps;
}

/** Draw `frames` frames without waiting for the screen: what each took in all, and on the CPU. */
async function unpaced(
  view: HeldView,
  frames: number,
  gauge: Gauge,
): Promise<{ total: number[]; cpu: number[] }> {
  const total: number[] = [];
  const cpu: number[] = [];
  let start = 0;
  for (let i = 0; i < frames; i++) {
    if (i % BATCH === 0) {
      await rest();
      start = performance.now();
    }
    view.frame();
    const drawn = performance.now();
    gauge.finish();
    const done = performance.now();
    cpu.push(drawn - start);
    total.push(done - start);
    start = done;
  }
  return { total, cpu };
}

/** Measure one view, both as it plays and as fast as it can be drawn. */
export async function measureView(
  stage: Stage,
  name: ViewName,
  frames: number,
  gauge: Gauge,
): Promise<ViewResult> {
  const view = new HeldView(stage, name);
  const costs: number[][] = [];
  const cpus: number[][] = [];
  for (let i = 0; i < PASSES; i++) {
    view.rewind(SETTLE);
    gauge.finish();
    const { total, cpu } = await unpaced(view, frames, gauge);
    costs.push(total);
    cpus.push(cpu);
  }
  const { calls, triangles } = gauge.counts();
  // Two takes, as the crew's line is dug before one long one would end.
  const gaps: number[] = [];
  for (let i = 0; i < 2; i++) {
    view.rewind(SETTLE);
    gaps.push(...(await paced(view, Math.ceil((frames * PACED) / 2))));
  }
  return {
    view: name,
    ...frameCost(costs),
    onTime: onTime(gaps),
    interval: median(gaps),
    cpu: frameCost(cpus).typical,
    calls,
    triangles,
  };
}

/** Measure all six views, in the same order each time. */
export async function measureAll(
  stage: Stage,
  frames: number,
  gauge: Gauge,
  progress: (view: ViewName, i: number) => void,
): Promise<ViewResult[]> {
  const results: ViewResult[] = [];
  for (const [i, name] of VIEW_NAMES.entries()) {
    progress(name, i);
    await nextFrame();
    results.push(await measureView(stage, name, frames, gauge));
  }
  return results;
}

/** Play the six views in turn for `seconds`, to warm the device as play does. */
export async function playFor(
  stage: Stage,
  seconds: number,
  progress: (left: number) => void,
): Promise<void> {
  const end = performance.now() + seconds * 1000;
  for (let i = 0; performance.now() < end; i++) {
    progress(Math.max(0, (end - performance.now()) / 1000));
    const view = new HeldView(stage, VIEW_NAMES[i % VIEW_NAMES.length] as ViewName);
    view.rewind(SETTLE);
    await paced(view, 300);
  }
}
