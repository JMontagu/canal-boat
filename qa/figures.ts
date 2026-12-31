/** The figures of one view, as the bench saves them. */
export interface ViewFigures {
  view: string;
  onTime: number;
  typical: number;
  slowest: number;
  cpu: number;
  calls: number;
  triangles: number;
}

/** More than this much slower counts as slower: two runs of one build differ by up to it. */
const NOISE = 0.1;
/** Nor does a change this small, in milliseconds: a phone's clock ticks only once in one. */
const TICK = 0.5;

/** Each view before and after a change, and what got slower by more than runs differ. */
export function compareFigures(
  before: readonly ViewFigures[],
  after: readonly ViewFigures[],
): { rows: Record<string, Record<string, string>>; slower: string[] } {
  const rows: Record<string, Record<string, string>> = {};
  const slower: string[] = [];
  for (const b of before) {
    const a = after.find((v) => v.view === b.view);
    if (!a) throw new Error(`${b.view} was only measured before`);
    const change = (key: 'typical' | 'slowest' | 'cpu'): string => {
      const by = a[key] / b[key] - 1;
      if (by > NOISE && a[key] - b[key] > TICK) slower.push(`${b.view}, ${key}`);
      return `${b[key].toFixed(1)} > ${a[key].toFixed(1)} (${by > 0 ? '+' : ''}${Math.round(by * 100)}%)`;
    };
    // Rounded down, so that a miss of the 99% target never shows as met.
    const share = (v: number): string => `${(Math.floor(v * 1000) / 10).toFixed(1)}%`;
    rows[b.view] = {
      'on time': `${share(b.onTime)} > ${share(a.onTime)}`,
      typical: change('typical'),
      slowest: change('slowest'),
      cpu: change('cpu'),
      calls: `${b.calls} > ${a.calls}`,
      triangles: `${Math.round(b.triangles / 1000)}k > ${Math.round(a.triangles / 1000)}k`,
    };
  }
  return { rows, slower };
}
