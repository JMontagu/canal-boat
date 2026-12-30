import { VIEW_NAMES, type ViewName } from './views';

/** What the page's address asks the bench to do. */
export interface BenchRequest {
  /** Draw this view, held still, instead of measuring. */
  hold: ViewName | null;
  /** Frames measured in each pass over a view. */
  frames: number;
  /** Names the build being measured, on the results. */
  label: string;
}

export const DEFAULT_FRAMES = 120;

/**
 * Read the page's address: `?bench` measures the six views, `?bench&hold=woods` holds one still.
 * Null when it asks for neither, and the game plays as ever.
 */
export function benchRequest(search: string): BenchRequest | null {
  const q = new URLSearchParams(search);
  if (!q.has('bench')) return null;
  const hold = q.get('hold');
  const frames = Math.floor(Number(q.get('frames')));
  return {
    hold: VIEW_NAMES.find((v) => v === hold) ?? null,
    frames: frames > 0 ? frames : DEFAULT_FRAMES,
    label: q.get('label') ?? '',
  };
}
