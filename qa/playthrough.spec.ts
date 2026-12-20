import { test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Check, GameState, RunRecord, StepRecord } from './types.ts';

// The QA playthrough: plays seed 7 from a fresh map to a docked boat, taking a screenshot and a
// state snapshot before every action. It never stops at the first problem: each action's checks
// and errors are recorded in run.json for the judge (judge.ts) to review alongside the screenshots.
// Set QA_STRICT=1 to fail the test when any check fails or any error is seen.

const SEED = 7;
const outDir = path.resolve(process.env.QA_OUT ?? 'qa-out/head');
const appDir = path.resolve(process.env.QA_APP_DIR ?? '.');

type Ctx = { page: Page; before: GameState | null; start: GameState | null };
type Step = {
  id: string;
  title: string;
  action: string;
  expect: string;
  /** Pause before the screenshot, so motion has started or settled. */
  settleMs?: number;
  run: (ctx: Ctx) => Promise<void>;
  check?: (after: GameState | null, ctx: Ctx) => Check[] | Promise<Check[]>;
};

const hook = <T>(page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(
    ([name, a]) => {
      const api = window.__canalBoat as unknown as Record<string, (...x: unknown[]) => unknown>;
      if (!api || typeof api[name as string] !== 'function') {
        throw new Error(`test hook __canalBoat.${name as string} is missing`);
      }
      return api[name as string]!(...(a as unknown[]));
    },
    [fn, args] as const,
  ) as Promise<T>;

const readState = (page: Page) =>
  page
    .evaluate(() => (window.__canalBoat ? window.__canalBoat.state() : null))
    .catch(() => null) as Promise<GameState | null>;

const waitFor = (page: Page, predicate: string, timeout: number) =>
  page.waitForFunction(predicate, undefined, { timeout, polling: 250 });

const check = (name: string, ok: boolean, detail = ''): Check => ({ name, ok, detail });
const num = (s: GameState | null, k: string) => Number(s?.[k] ?? NaN);

const steps: Step[] = [
  {
    id: 'open-panel',
    title: 'Fresh map',
    action: 'Press the backtick key to open the tuning panel.',
    expect: 'The tuning panel opens over the scene.',
    settleMs: 2500,
    run: async ({ page }) => page.keyboard.press('Backquote'),
    check: async (_after, { page }) => [
      check('panel visible', await page.locator('#panel').isVisible()),
    ],
  },
  {
    id: 'close-panel',
    title: 'Tuning panel open',
    action: 'Press the backtick key again to close the tuning panel.',
    expect: 'The panel closes and the map is unobstructed again.',
    settleMs: 500,
    run: async ({ page }) => page.keyboard.press('Backquote'),
    check: async (_after, { page }) => [
      check('panel hidden', !(await page.locator('#panel').isVisible())),
    ],
  },
  {
    id: 'survey',
    title: 'Map before surveying',
    action: 'Start a survey line at the canal end and aim it along the first part of the route.',
    expect:
      'Survey ink on a parchment wash with stakes and paper tags, turning no tighter than the minimum radius; dark ink where it can be dug.',
    run: async ({ page }) => {
      await hook<string>(page, 'survey', -30, 10);
    },
    check: (after) => [
      check('phase is surveying', after?.phase === 'surveying', `${after?.phase}`),
    ],
  },
  {
    id: 'approve',
    title: 'Survey line drawn',
    action: 'Approve the survey line.',
    expect:
      'Trees and flowers on the line are cleared all at once (trees chopped and falling, flowers wilting), then the crew starts digging.',
    run: async ({ page }) => {
      const ok = await hook<boolean>(page, 'approve');
      if (!ok) throw new Error('approve() returned false');
    },
    check: (after) => [
      check(
        'clearing or digging started',
        ['clearing', 'digging', 'building'].includes(String(after?.phase)),
        `${after?.phase}`,
      ),
    ],
  },
  {
    id: 'wait-dig',
    title: 'Crew at work',
    action: 'Wait for the crew (and masons, if needed) to finish this line.',
    expect:
      'A dug channel along the line, spoil piles beside it, flags gone where the canal reached them, retaining walls wherever a bank is too low.',
    settleMs: 1500,
    run: async ({ page }) =>
      void (await waitFor(page, `window.__canalBoat.state().phase === 'idle'`, 90_000)),
    check: (after, { start }) => [
      check('back to idle', after?.phase === 'idle', `${after?.phase}`),
      check(
        'canal got longer',
        num(after, 'pathLength') > num(start, 'pathLength'),
        `${num(start, 'pathLength')} -> ${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'undo',
    title: 'First line dug',
    action: 'Press Z to undo the whole surveyed line.',
    expect:
      'The line disappears: the channel, piles and walls are gone and the cleared trees and flowers grow back.',
    run: async ({ page }) => page.keyboard.press('KeyZ'),
    check: (after, { start }) => [
      check(
        'canal back to its starting length',
        num(after, 'pathLength') === num(start, 'pathLength'),
        `${num(start, 'pathLength')} vs ${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'dig-half',
    title: 'After undo',
    action: 'Survey and dig the first half of the guaranteed route to the dock.',
    expect:
      'About half of the route is dug, curving around the hill with stone walls where needed.',
    settleMs: 800,
    run: async ({ page }) => hook(page, 'digRoute', 0.5),
    check: (after, { before }) => [
      check(
        'canal got longer',
        num(after, 'pathLength') > num(before, 'pathLength'),
        `${num(before, 'pathLength')} -> ${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'dig-rest',
    title: 'Half the route dug',
    action: 'Survey and dig the rest of the route, joining the canal to the dock.',
    expect:
      'The canal reaches the dock; the light column goes out and the compass rose becomes a red wax seal.',
    settleMs: 800,
    run: async ({ page }) => hook(page, 'digRoute'),
    check: (after) => [
      check('connected to the dock', after?.connected === true, `${after?.connected}`),
      check('spoil piles exist', num(after, 'piles') > 0, `${num(after, 'piles')}`),
    ],
  },
  {
    id: 'open-weir',
    title: 'Canal joined to the dock',
    action: 'Press Space to open the weir.',
    expect:
      'The lock opens (with its windlass and timber sounds) and water starts filling the canal.',
    run: async ({ page }) => page.keyboard.press('Space'),
    check: (after, { before }) => [
      check(
        'lock state changed',
        after?.lock !== before?.lock,
        `${before?.lock} -> ${after?.lock}`,
      ),
    ],
  },
  {
    id: 'wait-dock',
    title: 'Water filling',
    action: 'Wait for the water to fill the canal and the boat to reach the dock.',
    expect:
      'The whole canal is wet, the boat moors at the dock and the people on the quay cheer as passengers walk ashore.',
    settleMs: 3000,
    run: async ({ page }) =>
      void (await waitFor(page, `window.__canalBoat.state().docked === true`, 120_000)),
    check: (after) => [
      check('boat docked', after?.docked === true, `${after?.docked}`),
      // Once joined to the dock the water runs on into the outflow canal, so it can exceed the path.
      check(
        'whole canal wet',
        num(after, 'wetCount') >= num(after, 'pathLength'),
        `${num(after, 'wetCount')} wet, canal ${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'watch-leave',
    title: 'Boat at the dock',
    action: 'Watch for eight seconds as the boat carries on along the outflow canal.',
    expect: 'Passengers have joined the crowd; the boat moves off along the outflow canal.',
    settleMs: 1500,
    run: async ({ page }) => page.waitForTimeout(8000),
  },
];

test('QA playthrough of seed 7', async ({ page, viewport }) => {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  let errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('requestfailed', (r) =>
    errors.push(`request failed: ${r.url()} ${r.failure()?.errorText}`),
  );

  await page.addInitScript((seed) => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      JSON.stringify({ contours: { alwaysOn: true }, map: { seed } }),
    );
  }, SEED);
  await page.goto('/');
  await page.waitForFunction(() => window.__canalBoat !== undefined, undefined, {
    timeout: 60_000,
  });

  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: appDir }).toString().trim();
  } catch {
    // Not a git checkout.
  }

  const run: RunRecord = {
    label: process.env.QA_LABEL ?? path.basename(outDir),
    seed: SEED,
    commit,
    startedAt: new Date().toISOString(),
    viewport: viewport ?? { width: 1280, height: 800 },
    steps: [],
    finalScreenshot: '',
    finalState: null,
    loadErrors: errors,
  };
  errors = [];
  const ctx: Ctx = { page, before: null, start: await readState(page) };

  for (const [i, step] of steps.entries()) {
    if (step.settleMs) await page.waitForTimeout(step.settleMs);
    const shot = `${String(i + 1).padStart(2, '0')}-${step.id}.jpg`;
    await page.screenshot({ path: path.join(outDir, shot), type: 'jpeg', quality: 80 });
    ctx.before = await readState(page);

    const t0 = Date.now();
    const checks: Check[] = [];
    try {
      await step.run(ctx);
      await page.waitForTimeout(150);
    } catch (e) {
      checks.push(check('action completed', false, (e as Error).message.split('\n')[0] ?? ''));
    }
    const after = await readState(page);
    checks.push(...((await step.check?.(after, ctx)) ?? []));

    const record: StepRecord = {
      index: i + 1,
      id: step.id,
      title: step.title,
      action: step.action,
      expect: step.expect,
      screenshot: shot,
      stateBefore: ctx.before,
      stateAfter: after,
      checks,
      errors,
      ms: Date.now() - t0,
    };
    errors = [];
    run.steps.push(record);
    const bad = checks.filter((c) => !c.ok).map((c) => c.name);
    console.log(`${record.index}. ${step.id}: ${bad.length ? `FAILED ${bad.join(', ')}` : 'ok'}`);
  }

  await page.waitForTimeout(500);
  run.finalScreenshot = `${String(steps.length + 1).padStart(2, '0')}-final.jpg`;
  await page.screenshot({
    path: path.join(outDir, run.finalScreenshot),
    type: 'jpeg',
    quality: 80,
  });
  run.finalState = await readState(page);
  if (errors.length) run.steps.at(-1)?.errors.push(...errors);
  fs.writeFileSync(path.join(outDir, 'run.json'), JSON.stringify(run, null, 2));

  if (process.env.QA_STRICT) {
    const problems = run.steps.flatMap((s) => [
      ...s.checks.filter((c) => !c.ok).map((c) => `${s.id}: ${c.name} (${c.detail})`),
      ...s.errors.map((e) => `${s.id}: ${e}`),
    ]);
    problems.push(...run.loadErrors.map((e) => `load: ${e}`));
    if (problems.length) throw new Error(`QA playthrough problems:\n${problems.join('\n')}`);
  }
});
