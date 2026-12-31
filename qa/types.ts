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
  /** Steps left out on purpose, and why. Missing from older runs. */
  skipped?: { index: number; id: string; reason: string }[];
  /** Screenshot after the last action. */
  finalScreenshot: string;
  finalState: GameState | null;
  /** Errors outside any step, such as during page load. */
  loadErrors: string[];
};

// Shape of qa-out/qa-findings.json, written by the optional judge (judge.ts).

export type Finding = {
  kind: 'failure' | 'regression' | 'improvement';
  severity: 'high' | 'medium' | 'low';
  title: string;
  steps: number[];
  evidence: string;
  suggestion: string;
};
export type StepNote = { step: number; asExpected: boolean; note: string };
export type Review = {
  verdict: 'looks good' | 'needs attention' | 'broken';
  summary: string;
  findings: Finding[];
  stepNotes: StepNote[];
};
export type Judgement = {
  review: Review;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

// The game's test hook (src/main.ts), as the playthrough sees it from outside the app.
declare global {
  interface Window {
    __canalBoat?: {
      state: () => GameState;
      survey?: (x: number, z: number) => string;
      approve?: () => boolean;
      /** Missing from builds older than the hook: the playthrough then runs in real time. */
      setTimeScale?: (n: number) => void;
      toggleLock?: () => string;
      ringOnScreen?: () => { x: number; y: number } | null;
      sealOnScreen?: () => { x: number; y: number } | null;
      toScreen?: (
        x: number,
        z: number,
        lift?: number,
      ) => { x: number; y: number; onScreen: boolean };
    };
  }
}

/** How two pictures of one view differ (`npm run bench -- compare`). */
export interface ImageDiff {
  pixels: number;
  changed: number;
  /** Changed pixels with every neighbour changed too, so not just an edge. */
  thick: number;
  /** The most any colour changed, in 255. */
  most: number;
}
