// Shape of qa-out/<run>/run.json, written by playthrough.spec.ts and read by judge.ts.

export type GameState = Record<string, unknown>;

export type Check = { name: string; ok: boolean; detail: string };

export type StepRecord = {
  index: number;
  id: string;
  title: string;
  /** What the step does, in player terms. */
  action: string;
  /** What a player should see once the action is done (judged on the next step's screenshot). */
  expect: string;
  /** Screenshot taken before the action, relative to the run directory. */
  screenshot: string;
  stateBefore: GameState | null;
  stateAfter: GameState | null;
  checks: Check[];
  /** Console errors, page errors and failed requests seen during the action. */
  errors: string[];
  ms: number;
};

export type RunRecord = {
  label: string;
  seed: number;
  commit: string;
  startedAt: string;
  viewport: { width: number; height: number };
  steps: StepRecord[];
  /** Screenshot after the last action. */
  finalScreenshot: string;
  finalState: GameState | null;
  /** Errors outside any step, such as during page load. */
  loadErrors: string[];
};

// The game's test hook (src/main.ts), as the playthrough sees it from outside the app.
declare global {
  interface Window {
    __canalBoat?: { state: () => GameState };
  }
}
