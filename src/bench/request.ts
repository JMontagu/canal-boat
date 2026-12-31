import { VIEW_NAMES, type ViewName } from './views';

/** What the page's address asks the bench to do. */
export interface BenchRequest {
  /** Draw this view, held still, instead of measuring. */
  hold: ViewName | null;
  /** Time the parts of this view's frames, instead of measuring all six. */
  parts: ViewName | null;
  /** Send the results back to the computer that served the page. */
  send: boolean;
  /** Frames measured in each pass over a view. */
  frames: number;
  /** Names the build being measured, on the results. */
  label: string;
}

export const DEFAULT_FRAMES = 120;

/**
 * Read the page's address: `?bench` measures the six views, `?bench&hold=woods` holds one still, and
 * `?bench&parts=digging` times the parts of one. `&send` sends the results to `qa/bench.ts`.
 * Null when it asks for neither, and the game plays as ever.
 */
export function benchRequest(search: string): BenchRequest | null {
  const q = new URLSearchParams(search);
  if (!q.has('bench')) return null;
  const named = (key: string): ViewName | null => VIEW_NAMES.find((v) => v === q.get(key)) ?? null;
  const frames = Math.floor(Number(q.get('frames')));
  return {
    hold: named('hold'),
    parts: named('parts'),
    send: q.has('send'),
    frames: frames > 0 ? frames : DEFAULT_FRAMES,
    label: q.get('label') ?? '',
  };
}
