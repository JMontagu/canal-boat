import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Check, GameState, RunRecord, StepRecord } from './types.ts';

// The QA playthrough: plays seed 7 from a fresh map to a docked boat the way a player does, with
// the real mouse and keyboard: hovering and clicking the canal end, aiming survey lines, clicking
// to approve, right-clicking to cancel, clicking the lock, scrolling and dragging the camera.
// Only the middle of the route is fast-forwarded through the test hook, to keep the run short.
//
// Before every action it takes a screenshot and a state snapshot. It never stops at the first
// problem: each action's checks and errors go into run.json for the report (report.ts) and the
// optional AI judge (judge.ts). Once it has played to the end, the test fails if any check failed or
// any error was seen. Set QA_STRICT=0 to only record them.
//
// Waits for the game (digging, building, the water and the boat) run the game QA_TIME_SCALE times
// faster than real time (default 6), and back at real time before the next screenshot, so the
// screenshots are taken at the same moments of play.

const SEED = 7;
const outDir = path.resolve(process.env.QA_OUT ?? 'qa-out/head');
const appDir = path.resolve(process.env.QA_APP_DIR ?? '.');
const VIEW = { width: 960, height: 600 };
/** Radians of orbit per pixel dragged: `camera.orbitSpeed`'s default. */
const ORBIT_SPEED = 0.005;
const TIME_SCALE = Number(process.env.QA_TIME_SCALE ?? 6);
/** Keep aim points this far inside the window, clear of the hint text and the FPS counter. */
const MARGIN = { x: 110, top: 90, bottom: 100 };

type Pt = { x: number; z: number };
type Points = {
  end: Pt | null;
  dock: Pt;
  lock: Pt;
  village: Pt;
  route: Pt[];
  bridges: { at: Pt; s: number }[];
  footpath: Pt[];
  scars: Pt[][];
};
type Screen = { x: number; y: number; onScreen: boolean };
type Ctx = { page: Page; before: GameState | null; start: GameState | null };
type Step = {
  id: string;
  /** Set to leave the step out of the run: the reason, shown in the log and the report. */
  skip?: string;
  title: string;
  action: string;
  expect: string;
  /** Pause before the screenshot, so motion has started or settled. */
  settleMs?: number;
  run: (ctx: Ctx) => Promise<void>;
  check?: (after: GameState | null, ctx: Ctx) => Check[] | Promise<Check[]>;
};

// ---- Reading the game (read-only hooks) ----

const readState = (page: Page) =>
  page
    .evaluate(() => (window.__canalBoat ? window.__canalBoat.state() : null))
    .catch(() => null) as Promise<GameState | null>;

const callHook = <T>(page: Page, fn: string, ...args: unknown[]) =>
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

const points = (page: Page) => callHook<Points>(page, 'points');
const toScreen = (page: Page, p: Pt, lift = 0) =>
  callHook<Screen>(page, 'toScreen', p.x, p.z, lift);
const cursorStyle = (page: Page) =>
  page.evaluate(() => document.querySelector('canvas')?.style.cursor ?? '');

const inFrame = (s: Screen) =>
  s.onScreen &&
  s.x > MARGIN.x &&
  s.x < VIEW.width - MARGIN.x &&
  s.y > MARGIN.top &&
  s.y < VIEW.height - MARGIN.bottom;

// ---- Playing with the mouse ----

/** Shift + right-drag pans the map, as a player does. */
async function dragPan(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.keyboard.down('Shift');
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up({ button: 'right' });
  await page.keyboard.up('Shift');
}

/** Scroll the wheel over the middle of the map. Positive zooms out. */
async function wheel(page: Page, deltaY: number, times = 1) {
  await page.mouse.move(VIEW.width / 2, VIEW.height / 2);
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, deltaY);
    await page.waitForTimeout(60);
  }
}

/** Screen positions of many map points in one round trip. */
const toScreenMany = (page: Page, pts: Pt[], lift = 0) =>
  page.evaluate(([list, l]) => list.map((p) => window.__canalBoat!.toScreen!(p.x, p.z, l)), [
    pts,
    lift,
  ] as const) as Promise<Screen[]>;

/**
 * Pan, and zoom out if needed, until every point is comfortably on screen. When a target is off
 * screen (even behind the camera), it walks the view along the canal route: the visible route
 * point nearest the target is dragged to the middle of the screen, as a player would.
 */
async function bringIntoView(page: Page, pts: Pt[], lift = 0) {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const centre = { x: VIEW.width / 2, y: VIEW.height / 2 };
  const { route } = await points(page);
  const goal = {
    x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
    z: pts.reduce((a, p) => a + p.z, 0) / pts.length,
  };
  for (let attempt = 0; attempt < 14; attempt++) {
    const s = await toScreenMany(page, pts, lift);
    if (s.every(inFrame)) {
      // Centre the targets once, so they are not squeezed into a corner of the screenshot.
      const cx = s.reduce((a, p) => a + p.x, 0) / s.length;
      const cy = s.reduce((a, p) => a + p.y, 0) / s.length;
      if (Math.hypot(cx - centre.x, cy - centre.y) < 160) return;
      await dragPan(page, { x: cx, y: cy }, centre);
      if ((await toScreenMany(page, pts, lift)).every(inFrame)) return;
      continue;
    }
    if (s.every((p) => p.onScreen)) {
      const cx = s.reduce((a, p) => a + p.x, 0) / s.length;
      const cy = s.reduce((a, p) => a + p.y, 0) / s.length;
      const spread = Math.max(
        ...s.map((p) => Math.abs(p.x - cx) / (VIEW.width / 2 - MARGIN.x)),
        ...s.map((p) => Math.abs(p.y - cy) / (VIEW.height / 2 - MARGIN.top)),
      );
      if (spread > 0.9) await wheel(page, 300, 2);
      else
        await dragPan(
          page,
          { x: clamp(cx, 20, VIEW.width - 20), y: clamp(cy, 20, VIEW.height - 20) },
          centre,
        );
      continue;
    }
    // Off screen: drag the visible route point nearest the goal to the middle.
    const crumbs = [...route.filter((_, i) => i % 3 === 0), ...pts];
    const cs = await toScreenMany(page, crumbs);
    let best = -1;
    for (const [i, c] of cs.entries()) {
      if (!inFrame(c)) continue;
      const d = Math.hypot(crumbs[i]!.x - goal.x, crumbs[i]!.z - goal.z);
      const bd =
        best < 0 ? Infinity : Math.hypot(crumbs[best]!.x - goal.x, crumbs[best]!.z - goal.z);
      if (d < bd) best = i;
    }
    const near = best >= 0 ? cs[best]! : null;
    if (!near || Math.hypot(near.x - centre.x, near.y - centre.y) < 40) await wheel(page, 300, 2);
    else await dragPan(page, near, centre);
  }
  throw new Error('could not bring the target into view');
}

/** Move the mouse onto a map point, in steps so the game sees pointer moves along the way. */
async function moveTo(page: Page, p: Pt, lift = 0) {
  const s = await stillOnScreen(page, p, lift);
  await page.mouse.move(s.x, s.y, { steps: 15 });
}

/** Wait until the game has drawn two more frames, so anything that moves has moved. */
const nextFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );

/**
 * Where `p` is on screen once the camera has stopped easing (or after 40 frames). It goes by
 * frames, not time: the software renderer may draw only two a second, and between two of them even
 * a moving view stands still.
 */
async function stillOnScreen(page: Page, p: Pt, lift = 0): Promise<Screen> {
  let s = await toScreen(page, p, lift);
  for (let i = 0; i < 20; i++) {
    await nextFrames(page);
    const next = await toScreen(page, p, lift);
    const moved = Math.hypot(next.x - s.x, next.y - s.y);
    s = next;
    if (moved < 0.5) break;
  }
  return s;
}

/** Where the canal end's ring is on screen. It floats, so this is not where the ground is. */
const ringOnScreen = async (page: Page): Promise<Screen> => {
  await stillOnScreen(page, (await points(page)).end!);
  const s = await page.evaluate(() => window.__canalBoat!.ringOnScreen?.());
  return (s ?? toScreen(page, (await points(page)).end!)) as Screen;
};

/** Move the mouse onto the canal end's ring. */
const moveToRing = async (page: Page) => {
  const s = await ringOnScreen(page);
  await page.mouse.move(s.x, s.y, { steps: 15 });
};

const click = async (page: Page) => {
  await page.mouse.down();
  await page.mouse.up();
};

/** Set the game's speed. A build without the hook (an older baseline) just runs in real time. */
const setTimeScale = (page: Page, n: number) =>
  page.evaluate((x) => window.__canalBoat?.setTimeScale?.(x), n);

/**
 * Wait for the game to reach `predicate`, with the game running TIME_SCALE times faster, then
 * back to real time.
 */
async function fastWait(page: Page, predicate: string, timeout: number) {
  await setTimeScale(page, TIME_SCALE);
  try {
    await page.waitForFunction(predicate, undefined, { timeout, polling: 100 });
  } finally {
    await setTimeScale(page, 1);
  }
}

const check = (name: string, ok: boolean, detail = ''): Check => ({ name, ok, detail });
const num = (s: GameState | null, k: string) => Number(s?.[k] ?? NaN);
const phaseIs = (after: GameState | null, ...phases: string[]) =>
  check(
    `phase is ${phases.join(' or ')}`,
    phases.includes(String(after?.phase)),
    `${after?.phase}`,
  );

/** The route point a little way out from the canal end, for the first survey line. */
const FIRST_AIM = 14;
/**
 * The route point `beyond` samples past where the route first meets the village path, to aim a
 * survey line across the path.
 */
function acrossPath(p: Points, beyond = 10): Pt {
  const k = p.route.findIndex((r) => p.footpath.some((f) => Math.hypot(f.x - r.x, f.z - r.z) < 1));
  if (k < 0) throw new Error('the route never meets the village path');
  return p.route[Math.min(p.route.length - 1, k + beyond)]!;
}
/** Samples left at the end of the route for the player to survey into the dock by hand. */
const LAST_STRETCH = 14;

const steps: Step[] = [
  {
    id: 'hover-end',
    title: 'Fresh map',
    // Give the first frames time to draw before the first screenshot.
    settleMs: 1500,
    action: 'Move the mouse onto the ringed canal end.',
    expect: 'The canal end highlights and the pointer becomes a hand, showing it can be picked up.',
    run: async ({ page }) => {
      const { end, route } = await points(page);
      await bringIntoView(page, [end!, route[FIRST_AIM]!]);
      await moveToRing(page);
    },
    check: async (_a, { page }) => [
      check('pointer cursor over the canal end', (await cursorStyle(page)) === 'pointer'),
    ],
  },
  {
    id: 'pick-up-end',
    title: 'Hovering the canal end',
    action: 'Click the canal end to start a survey line.',
    expect: 'A survey line starts from the canal end.',
    run: async ({ page }) => click(page),
    check: (after) => [phaseIs(after, 'surveying')],
  },
  {
    id: 'aim-survey',
    title: 'Survey started',
    action: 'Move the mouse out along the route to aim the survey line.',
    expect:
      'Survey ink on a parchment wash follows the mouse, with stakes and paper tags, turning no tighter than the minimum radius; dark ink where it can be dug. Where the line would be embanked or cut, short ink strokes (hachures) run down the slopes beside it (pounds AC-9). Each tree the line would fell stands as an ink drawing of a tree on cut-out parchment in place of the 3D tree (nature AC-9), and each flower it would clear as a small ink drawing with a pale wash of its colour, at its true size, in place of the 3D flower (nature AC-11).',
    run: async ({ page }) => moveTo(page, (await points(page)).route[FIRST_AIM]!),
    check: (after) => [
      phaseIs(after, 'surveying'),
      check(
        'trees in the way are drawn on paper',
        num(after, 'markedTrees') > 0,
        `${num(after, 'markedTrees')}`,
      ),
      check(
        'flowers in the way are drawn on paper',
        num(after, 'markedFlowers') > 0,
        `${num(after, 'markedFlowers')}`,
      ),
    ],
  },
  {
    id: 'approve',
    title: 'Survey line aimed',
    action: 'Click to place the line, then click again in the same spot to approve it.',
    expect:
      'The paper trees and flowers turn back into 3D ones, and the trees and flowers on the line are cleared all at once (trees chopped and falling, flowers wilting), then the crew starts digging.',
    run: async ({ page }) => {
      await click(page);
      await click(page);
    },
    check: (after) => [
      phaseIs(after, 'clearing', 'digging', 'building'),
      check('no paper trees left', num(after, 'markedTrees') === 0, `${num(after, 'markedTrees')}`),
      check(
        'no paper flowers left',
        num(after, 'markedFlowers') === 0,
        `${num(after, 'markedFlowers')}`,
      ),
    ],
  },
  {
    id: 'wait-dig',
    title: 'Crew at work',
    action: 'Wait for the crew (and masons, if needed) to finish this line.',
    expect:
      'A dug channel along the line with no heaps of earth beside it, flags gone where the canal reached them, low banks of bare earth where the ground dips, and level water-side edges.',
    settleMs: 1500,
    run: async ({ page }) =>
      void (await fastWait(page, `window.__canalBoat.state().phase === 'idle'`, 90_000)),
    check: (after, { start }) => [
      phaseIs(after, 'idle'),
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
    action: 'Click the parchment undo button in the bottom-left corner to undo the whole line.',
    expect:
      'A small scrap of parchment with an inked arrow curling back on itself, no words, sits in the bottom-left corner (above the controls hint while it shows), in the survey’s ink and paper (undo-redo AC-12). Clicked, the line disappears: the channel and walls are gone and the cleared trees and flowers grow back, and no survey starts (undo-redo AC-11).',
    run: async ({ page }) => page.click('.undo-button'),
    check: (after, { before, start }) => [
      check('undo button shown full', before?.undoButton === 'full', `${before?.undoButton}`),
      phaseIs(after, 'idle'),
      check(
        'canal back to its starting length',
        num(after, 'pathLength') === num(start, 'pathLength'),
        `${num(start, 'pathLength')} vs ${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'survey-village',
    title: 'After undo',
    action:
      'Zoom out with the mouse wheel until the village is in view, click the canal end and aim the survey line into the village.',
    expect: 'The line is blocked at the first house: ochre ink, and it cannot be approved.',
    run: async ({ page }) => {
      const { end, village } = await points(page);
      await wheel(page, 300, 3);
      await bringIntoView(page, [end!, village]);
      await moveToRing(page);
      await click(page);
      await moveTo(page, village);
    },
    check: (after) => [phaseIs(after, 'surveying')],
  },
  {
    id: 'cancel-survey',
    title: 'Survey aimed into the village',
    action: 'Right-click to cancel the survey.',
    expect: 'The survey line disappears and nothing is dug.',
    run: async ({ page }) => {
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
    },
    check: (after, { start }) => [
      phaseIs(after, 'idle'),
      check(
        'nothing was dug',
        num(after, 'pathLength') === num(start, 'pathLength'),
        `${num(after, 'pathLength')}`,
      ),
    ],
  },
  {
    id: 'survey-path',
    title: 'Survey cancelled',
    action:
      'Zoom back in on the canal end, click it and aim the survey line across the village path.',
    expect:
      'Where the line crosses the path, a paper cut-out lies on the ground: an inked elevation of a humpbacked arch bridge, across the line, in the survey’s ink and parchment, with an inked paper strip along any re-routed path and any ramp up to the bridge (village-path AC-13, pounds AC-17). Hachures run down the slopes beside the line, and none lie over the bridge or the strips. Trees the line, the bridge or the re-route would fell are drawn as paper trees (nature AC-10).',
    run: async ({ page }) => {
      const p = await points(page);
      const target = acrossPath(p);
      await wheel(page, -300, 4);
      await bringIntoView(page, [p.end!, target]);
      await moveToRing(page);
      await click(page);
      await moveTo(page, target);
    },
    check: (after) => [
      phaseIs(after, 'surveying'),
      check(
        'a bridge is previewed',
        num(after, 'previewBridges') > 0,
        `${num(after, 'previewBridges')}`,
      ),
      check('nothing built yet', num(after, 'bridges') === 0, `${num(after, 'bridges')}`),
    ],
  },
  {
    id: 'cancel-path-survey',
    title: 'Survey aimed across the village path',
    action: 'Right-click to cancel the survey.',
    expect: 'The survey line and the bridge cut-out go; the path is as it was.',
    run: async ({ page }) => {
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
    },
    check: (after) => [
      phaseIs(after, 'idle'),
      check('cut-outs gone', num(after, 'previewBridges') === 0, `${num(after, 'previewBridges')}`),
    ],
  },
  {
    id: 'fast-forward',
    title: 'Survey across the path cancelled',
    action:
      'Fast-forward: survey and dig most of the guaranteed route through the test hook, leaving the last stretch to the dock.',
    expect:
      'Most of the route is dug, curving around the hill, with embankments and cuttings where the land needs them.',
    settleMs: 300,
    run: async ({ page }) => {
      const { route } = await points(page);
      await callHook(page, 'digRoute', (route.length - LAST_STRETCH) / route.length);
    },
    check: (after, { start }) => [
      check(
        'canal got longer',
        num(after, 'pathLength') > num(start, 'pathLength'),
        `${num(start, 'pathLength')} -> ${num(after, 'pathLength')}`,
      ),
      check('not joined to the dock yet', after?.connected === false, `${after?.connected}`),
    ],
  },
  {
    id: 'aim-dock',
    title: 'Last stretch to the dock',
    action: 'Pan to the dock, click the canal end and aim the survey line at the compass rose.',
    expect:
      'The line snaps onto the compass rose at the dock, under the shimmering column of light.',
    settleMs: 300,
    run: async ({ page }) => {
      const { end, dock } = await points(page);
      await bringIntoView(page, [end!, dock]);
      await moveToRing(page);
      await click(page);
      await moveTo(page, dock);
    },
    check: (after) => [phaseIs(after, 'surveying')],
  },
  {
    id: 'approve-dock',
    title: 'Survey snapped to the dock',
    action: 'Click twice to place the line into the dock and approve it, and wait for the crew.',
    expect:
      'The canal reaches the dock; the light column goes out and the compass rose becomes a red wax seal.',
    run: async ({ page }) => {
      await click(page);
      await click(page);
      await fastWait(page, `window.__canalBoat.state().phase === 'idle'`, 90_000);
    },
    check: (after) => [
      check('connected to the dock', after?.connected === true, `${after?.connected}`),
      // Seed 7's route crosses the village path near the lock and near the dock (village-path AC-8).
      check('two path bridges', num(after, 'bridges') === 2, `${num(after, 'bridges')}`),
    ],
  },
  {
    id: 'path-scar',
    title: 'Canal joined to the dock',
    action:
      'Pan to the middle of the longest stretch of village path a re-route left behind, beside the path’s new line.',
    expect:
      'The path runs over the stone bridge on its new line; its old line stays beside it as a faint scar of worn ground, not wiped away (village-path AC-14, AC-15).',
    settleMs: 300,
    run: async ({ page }) => {
      const { scars, footpath } = await points(page);
      const longest = [...scars].sort((a, b) => b.length - a.length)[0];
      if (!longest) throw new Error('no re-route left an old stretch');
      // The middle of the old line, and the new line nearest it, side by side.
      const mid = longest[Math.floor(longest.length / 2)] as Pt;
      const away = (p: Pt) => Math.hypot(p.x - mid.x, p.z - mid.z);
      const known = new Set(longest.map((p) => `${p.x},${p.z}`));
      const path = footpath.filter((p) => !known.has(`${p.x},${p.z}`));
      const next = [...path].sort((a, b) => away(a) - away(b))[0];
      await bringIntoView(page, next ? [mid, next] : [mid], 1);
    },
    check: async (_after, { page }) => {
      const { scars } = await points(page);
      return [check('re-routes left scars', scars.length > 0, `${scars.length}`)];
    },
  },
  {
    id: 'click-lock',
    title: 'Old path scar beside the bridge',
    action: 'Pan to the lock and click it to open the weir.',
    expect:
      'The lock opens (with its windlass and timber sounds) and water starts filling the canal.',
    settleMs: 300,
    run: async ({ page }) => {
      const { lock } = await points(page);
      await bringIntoView(page, [lock], 1);
      await moveTo(page, lock, 1);
      await click(page);
    },
    check: (after, { before }) => [
      check(
        'lock state changed',
        after?.lock !== before?.lock,
        `${before?.lock} -> ${after?.lock}`,
      ),
    ],
  },
  {
    id: 'under-bridge',
    title: 'Water filling',
    action:
      'Pan to the first village path bridge and watch the boat follow the water under its arch.',
    expect:
      'The boat passes under the stone arch without touching it, and the water runs on beyond the bridge (village-path AC-12).',
    run: async ({ page }) => {
      const { bridges } = await points(page);
      const first = bridges[0];
      if (!first) throw new Error('no path bridge on the route');
      await bringIntoView(page, [first.at], 1);
      await fastWait(page, `window.__canalBoat.state().boatS > ${first.s + 9}`, 90_000);
      // All but still until the next step, so the boat is not past the dock before it starts.
      await setTimeScale(page, 0.1);
    },
    check: async (after, { page }) => {
      const first = (await points(page)).bridges[0];
      return [
        check(
          'boat past the first bridge',
          first !== undefined && num(after, 'boatS') > first.s,
          `boat at ${num(after, 'boatS').toFixed(1)}, bridge at ${first?.s.toFixed(1)}`,
        ),
      ];
    },
  },
  {
    id: 'wait-dock',
    title: 'Boat past the first bridge',
    action:
      'Wait for the water to fill the canal, pan to the dock, and catch the boat as it passes the quay.',
    expect:
      'The whole canal is wet, the boat glides past the quay without stopping and the people on the quay cheer.',
    settleMs: 300,
    run: async ({ page }) => {
      // The camera stayed at the bridge, so pan to the dock, with the game all but still so the
      // boat is not past it before the view gets there.
      await setTimeScale(page, 0.1);
      await bringIntoView(page, [(await points(page)).dock], 1);
      // Up out of the village's roofs, to see the quay.
      await wheel(page, 300, 2);
      // The page itself changes the game's speed, on the frame the bow gets there: fast up to
      // the approach, real time to the dock, then all but still, so the next screenshot catches
      // the boat alongside the quay.
      const speedUntil = async (speed: number, short: number, then: number) => {
        await setTimeScale(page, speed);
        await page.waitForFunction(
          ([short, then]) => {
            const game = window.__canalBoat!;
            const { boatS, dockS } = game.state() as { boatS: number; dockS: number };
            if (boatS < dockS - short!) return false;
            game.setTimeScale!(then!);
            return true;
          },
          [short, then],
          { timeout: 120_000, polling: 'raf' },
        );
      };
      await speedUntil(4, 10, 1);
      await speedUntil(1, 0, 0.1);
    },
    check: (after) => [
      check(
        'boat at the quay',
        num(after, 'boatS') > num(after, 'dockS') - 1.5,
        `bow at ${num(after, 'boatS').toFixed(1)}, dock at ${num(after, 'dockS').toFixed(1)}`,
      ),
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
    action:
      'Watch for eight seconds of play as the boat carries on along the outflow canal and leaves.',
    expect:
      'The boat moves off along the outflow canal and has faded out before the edge of the map.',
    run: async ({ page, before }) => {
      await setTimeScale(page, 1);
      const t = Number(before?.time);
      // A build without game time in its state just waits eight real seconds.
      if (Number.isFinite(t))
        await fastWait(page, `window.__canalBoat.state().time >= ${t + 8}`, 30_000);
      else await page.waitForTimeout(8000);
    },
  },
];

/**
 * Turn the camera to look in from outside one edge of the map, as low as it goes, as a player
 * would: an orbit drag, then the arrow key held until the view stops at that edge.
 */
async function lookLow(page: Page, azimuth: number) {
  const camera = async () => (await readState(page))!.camera as { azimuth: number };
  const turn = azimuth - (await camera()).azimuth;
  const short = Math.atan2(Math.sin(turn), Math.cos(turn));
  const x = VIEW.width / 2 + short / (2 * ORBIT_SPEED);
  await page.mouse.move(x, VIEW.height / 2 + 200);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x - short / ORBIT_SPEED, VIEW.height / 2 - 200, { steps: 12 });
  await page.mouse.up({ button: 'right' });
  // How far the view has gone toward that edge. It may still slide along it after it stops.
  const reach = async () => {
    const c = (await readState(page))!.camera as { x: number; z: number };
    return Math.sin(azimuth) * c.x + Math.cos(azimuth) * c.z;
  };
  await page.keyboard.down('ArrowDown');
  let last = -Infinity;
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(400);
    const now = await reach();
    if (now - last < 0.5) break;
    last = now;
  }
  await page.keyboard.up('ArrowDown');
}

const LOW_EDGES = [
  ['east', Math.PI / 2],
  ['south', 0],
  ['west', -Math.PI / 2],
  ['north', Math.PI],
] as const;

for (const [i, [edge, azimuth]] of LOW_EDGES.entries()) {
  steps.push({
    id: `low-${edge}`,
    title: i === 0 ? 'Boat leaving along the outflow' : `Low over the ${LOW_EDGES[i - 1]![0]} edge`,
    action: `Orbit low and pan to the ${edge} edge of the map.`,
    expect:
      'The map is a model on a parchment survey: its cut face is solid earth down to the sheet, a faint ink line runs round its top, the sheet carries contours, woods and the canals and path in flat ink, and no empty background shows past any edge (survey-backdrop AC-1, AC-2, AC-3, AC-11, AC-12).',
    settleMs: 300,
    run: async ({ page }) => lookLow(page, azimuth),
  });
}

const save = (dir: string, run: RunRecord) =>
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run, null, 2));

/**
 * Play `steps` on a fresh map of seed 7 in a window of `view`, saving a screenshot before each
 * step and run.json into `dir`.
 */
async function play(
  page: Page,
  steps: Step[],
  dir: string,
  view: { width: number; height: number },
) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });

  let errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('requestfailed', (r) =>
    errors.push(`request failed: ${r.url()} ${r.failure()?.errorText}`),
  );

  await page.setViewportSize(view);
  await page.addInitScript((seed) => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      // The mouse wheel zooms rather than pans, whatever the scroll device looks like.
      JSON.stringify({
        opening: { play: false },
        contours: { alwaysOn: true },
        map: { seed },
        camera: { inputMode: 'mouse' },
      }),
    );
  }, SEED);
  await page.goto('/');
  // The game takes no input until the loading screen fades (a baseline build may have none).
  await page.waitForFunction(
    () => window.__canalBoat !== undefined && !document.getElementById('loading'),
    undefined,
    { timeout: 60_000 },
  );

  let commit = 'unknown';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: appDir }).toString().trim();
  } catch {
    // Not a git checkout.
  }

  const run: RunRecord = {
    label: process.env.QA_LABEL ?? path.basename(dir),
    seed: SEED,
    commit,
    startedAt: new Date().toISOString(),
    viewport: view,
    steps: [],
    skipped: [],
    finalScreenshot: '',
    finalState: null,
    loadErrors: errors,
  };
  errors = [];
  const ctx: Ctx = { page, before: null, start: await readState(page) };

  for (const [i, step] of steps.entries()) {
    if (step.skip) {
      run.skipped?.push({ index: i + 1, id: step.id, reason: step.skip });
      console.log(`${i + 1}. ${step.id}: SKIPPED ${step.skip}`);
      continue;
    }
    if (step.settleMs) await page.waitForTimeout(step.settleMs);
    const shot = `${String(i + 1).padStart(2, '0')}-${step.id}.jpg`;
    await page.screenshot({ path: path.join(dir, shot), type: 'jpeg', quality: 80 });
    ctx.before = await readState(page);

    const t0 = Date.now();
    const checks: Check[] = [];
    try {
      await step.run(ctx);
      await page.waitForTimeout(200);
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
    // Saved after every step, so a run that times out still leaves a report up to that point.
    save(dir, run);
    const bad = checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`);
    console.log(`${record.index}. ${step.id}: ${bad.length ? `FAILED ${bad.join(', ')}` : 'ok'}`);
  }

  await page.waitForTimeout(500);
  run.finalScreenshot = `${String(steps.length + 1).padStart(2, '0')}-final.jpg`;
  await page.screenshot({
    path: path.join(dir, run.finalScreenshot),
    type: 'jpeg',
    quality: 80,
  });
  run.finalState = await readState(page);
  if (errors.length) run.steps.at(-1)?.errors.push(...errors);
  save(dir, run);

  if (process.env.QA_STRICT !== '0') {
    const problems = run.steps.flatMap((s) => [
      ...s.checks.filter((c) => !c.ok).map((c) => `${s.id}: ${c.name} (${c.detail})`),
      ...s.errors.map((e) => `${s.id}: ${e}`),
    ]);
    problems.push(...run.loadErrors.map((e) => `load: ${e}`));
    if (problems.length) throw new Error(`QA playthrough problems:\n${problems.join('\n')}`);
  }
}

test('QA playthrough of seed 7', async ({ page }) => {
  await play(page, steps, outDir, VIEW);
});

// ---- Playing on a phone, with touches only (survey AC-19) ----

/** A phone's screen, in CSS pixels. */
const PHONE = { width: 390, height: 844 };

/** Real touch events through the browser, so the game sees touch pointers, as on a phone. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })),
    });
  return {
    tap: async (p: { x: number; y: number }) => {
      // Without waiting for the page in between: a slow frame would make it a long press.
      await Promise.all([send('touchStart', [p]), send('touchEnd', [])]);
    },
    slide: async (from: { x: number; y: number }, to: { x: number; y: number }, steps = 12) => {
      await send('touchStart', [from]);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        await send('touchMove', [
          { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
        ]);
        await page.waitForTimeout(16);
      }
      await send('touchEnd', []);
    },
  };
}

/** The route point the phone run aims at by sliding, and the one it then taps. */
const PHONE_SLIDE = 10;
const PHONE_TAP = 16;

const phoneSteps: Step[] = [
  {
    id: 'phone-start',
    title: 'Fresh map on a phone',
    settleMs: 1500,
    action: 'Tap the ringed canal end.',
    expect:
      'The canal end is picked up: the land the line can reach fades to a parchment wash bounded by inked turning circles, with a short straight survey line ahead of the end, plain at a glance (survey AC-17, AC-19).',
    run: async ({ page }) => {
      await (await fingers(page)).tap(await ringOnScreen(page));
    },
    check: (after) => [
      phaseIs(after, 'surveying'),
      check('the end is held', after?.touchHeld === true, `${after?.touchHeld}`),
    ],
  },
  {
    id: 'phone-held',
    title: 'Canal end held',
    settleMs: 600,
    action: 'Slide a finger out along the route to aim the survey line.',
    expect:
      'The survey line follows the finger, its target held a little above the fingertip, with stakes and paper tags in dark ink; the parchment wash stays (survey AC-11, AC-12).',
    run: async ({ page }) => {
      const { end, route } = await points(page);
      const from = await toScreen(page, end!);
      const to = await toScreen(page, route[PHONE_SLIDE]!);
      await (await fingers(page)).slide({ x: from.x, y: from.y + 70 }, { x: to.x, y: to.y + 60 });
    },
    check: (after) => [
      phaseIs(after, 'surveying'),
      check('the line has stakes', num(after, 'flags') > 0, `${num(after, 'flags')}`),
      check('the end is still held', after?.touchHeld === true, `${after?.touchHeld}`),
    ],
  },
  {
    id: 'phone-tap-aim',
    title: 'Line aimed by sliding',
    action: 'Tap a spot further along the route to put the target there.',
    expect:
      'The line now runs to where the finger tapped, still surveyed and not dug (survey AC-11).',
    run: async ({ page }) => {
      const { route } = await points(page);
      await (await fingers(page)).tap(await toScreen(page, route[PHONE_TAP]!));
    },
    check: (after) => [phaseIs(after, 'surveying')],
  },
  {
    id: 'phone-approve',
    title: 'Line aimed by tapping',
    action: 'Tap the wax seal to approve the line.',
    expect:
      'The parchment wash fades and the work begins: trees and flowers on the line are cleared, then the crew digs (survey AC-14, AC-17).',
    settleMs: 300,
    run: async ({ page }) => {
      const seal = await page.evaluate(() => window.__canalBoat!.sealOnScreen!());
      await (await fingers(page)).tap(seal!);
    },
    check: (after) => [
      phaseIs(after, 'clearing', 'digging', 'building'),
      check('the end is put down', after?.touchHeld === false, `${after?.touchHeld}`),
    ],
  },
];

test.describe('on a phone', () => {
  test.use({ hasTouch: true });
  test('QA touch playthrough of seed 7 on a phone', async ({ page }) => {
    await play(page, phoneSteps, path.join(outDir, 'phone'), PHONE);
  });
});

/**
 * A bridge close up: with its frame up, then finished, the towpath under it (bridges AC-14). Its
 * build time is drawn out so that the frame can be photographed; the playthrough above runs at the
 * game's own.
 */
test('QA close-up of a bridge going up, seed 7', async ({ page }) => {
  test.skip(!!process.env.QA_APP_DIR, 'only for this checkout’s bridges');
  const buildTime = 24;
  await page.setViewportSize(VIEW);
  await page.addInitScript(
    ([seed, takes]) =>
      localStorage.setItem(
        'canal-boat-alpha-config',
        JSON.stringify({
          opening: { play: false },
          map: { seed },
          camera: { inputMode: 'mouse' },
          bridge: { buildTime: takes },
        }),
      ),
    [SEED, buildTime],
  );
  await page.goto('/');
  await page.waitForFunction(
    () => window.__canalBoat !== undefined && !document.getElementById('loading'),
    undefined,
    { timeout: 60_000 },
  );
  const shots = path.join(outDir, 'bridge');
  fs.mkdirSync(shots, { recursive: true });
  const { route } = await points(page);
  // Survey along the route a stretch at a time, until a line needs a bridge.
  let bridges = 0;
  for (let i = 5; i < route.length && bridges === 0; i += 6) {
    await page.evaluate((to) => window.__canalBoat!.survey!(to.x, to.z), route[i]!);
    // The line's path works are planned a moment after the aim: then the paper bridge is up.
    await page.waitForTimeout(1500);
    await page.evaluate((to) => window.__canalBoat!.survey!(to.x, to.z), route[i]!);
    await page.waitForTimeout(500);
    if (Number((await readState(page))!.previewBridges) > 0) {
      await bringIntoView(page, [route[i]!], 1);
      await page.mouse.wheel(0, -500);
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(shots, 'survey.jpg') });
      await page.mouse.wheel(0, 500);
    }
    await page.evaluate(() => {
      window.__canalBoat!.setTimeScale!(16);
      window.__canalBoat!.approve!();
    });
    await page.waitForFunction(
      () => {
        const s = window.__canalBoat!.state();
        if (Number(s.bridges) > 0) window.__canalBoat!.setTimeScale!(1);
        return Number(s.bridges) > 0 || s.phase === 'idle';
      },
      undefined,
      { timeout: 120_000 },
    );
    bridges = Number((await readState(page))!.bridges);
  }
  expect(bridges).toBeGreaterThan(0);
  await bringIntoView(page, [(await points(page)).bridges[0]!.at], 1);
  await page.mouse.wheel(0, -500);
  // A shot every few seconds of the masons' work, the frame up in the middle ones.
  for (let k = 0; (await readState(page))!.phase === 'building'; k++) {
    await page.screenshot({ path: path.join(shots, `building-${k}.jpg`) });
    const from = Number((await readState(page))!.time);
    await fastWait(
      page,
      `window.__canalBoat.state().time >= ${from + buildTime / 6} || window.__canalBoat.state().phase === 'idle'`,
      60_000,
    );
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(shots, 'finished.jpg') });
});

/**
 * The boat on a sharp bend, its stern swung out and its rudder over, from the default camera and
 * close up (boat-and-completion AC-20). Seed 7's own route bends too gently to show it.
 */
test('QA the boat taking a sharp bend, seed 7', async ({ page }) => {
  test.skip(!!process.env.QA_APP_DIR, 'only for this checkout’s boat');
  await page.setViewportSize(VIEW);
  await page.addInitScript(
    (seed) =>
      localStorage.setItem(
        'canal-boat-alpha-config',
        JSON.stringify({
          opening: { play: false },
          map: { seed },
          camera: { inputMode: 'mouse' },
          path: { enabled: false },
        }),
      ),
    SEED,
  );
  await page.goto('/');
  await page.waitForFunction(
    () => window.__canalBoat !== undefined && !document.getElementById('loading'),
    undefined,
    { timeout: 60_000 },
  );
  const shots = path.join(outDir, 'bend');
  fs.mkdirSync(shots, { recursive: true });
  const { route } = await points(page);
  // On along the route a little, then hard round to one side.
  const [a, b] = [route[0]!, route[12]!];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const [dx, dz] = [(b.x - a.x) / len, (b.z - a.z) / len];
  const side = (on: number, out: number) => ({
    x: b.x + dx * on - dz * out,
    z: b.z + dz * on + dx * out,
  });
  const targets = [b, side(6, 10), side(4, 22)];
  for (const to of targets) {
    await page.evaluate((p) => {
      window.__canalBoat!.survey!(p.x, p.z);
      window.__canalBoat!.setTimeScale!(16);
      window.__canalBoat!.approve!();
    }, to);
    await fastWait(page, `window.__canalBoat.state().phase === 'idle'`, 120_000);
  }
  await page.evaluate(() => {
    window.__canalBoat!.setTimeScale!(1);
    window.__canalBoat!.toggleLock!();
  });
  // Going into the bend, and well round it: slowed as soon as the rudder is that far over.
  for (const [name, over] of [
    ['entering', 0.15],
    ['round', 0.5],
  ] as const) {
    await page.waitForFunction(
      (least) => {
        const hit = Math.abs(Number(window.__canalBoat!.state().rudder)) >= least;
        if (hit) window.__canalBoat!.setTimeScale!(0.1);
        return hit;
      },
      over,
      { timeout: 120_000 },
    );
    await page.screenshot({ path: path.join(shots, `${name}.jpg`) });
    await page.mouse.wheel(0, -2000);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(shots, `${name}-close.jpg`) });
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__canalBoat!.setTimeScale!(1));
  }
});

/**
 * The opening, from the start menu to the lit ring, on a laptop and a phone held upright: a picture
 * of each beat (opening AC-2, AC-5, AC-6, AC-17). The film is all but stopped for each.
 */
for (const [name, view] of [
  ['laptop', VIEW],
  ['phone', { width: 390, height: 844 }],
] as const)
  test(`QA the opening on a ${name}, seed 7`, async ({ page }) => {
    test.skip(!!process.env.QA_APP_DIR, 'only for this checkout’s opening');
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(view);
    await page.addInitScript(
      (seed) => localStorage.setItem('canal-boat-alpha-config', JSON.stringify({ map: { seed } })),
      SEED,
    );
    const shots = path.join(outDir, 'opening', name);
    fs.mkdirSync(shots, { recursive: true });
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Start game' });
    await button.waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, '1-menu.jpg') });
    await button.click();
    await page.waitForFunction(() => Number(window.__canalBoat!.state().opening) > 0);
    const slow = (n: number) => page.evaluate((x) => window.__canalBoat!.setTimeScale!(x), n);
    await slow(0.01);
    await page.waitForFunction(() => !document.getElementById('loading'));
    for (const [beat, at] of [
      ['2-first', 0],
      ['3-boat', 3],
      ['4-bump', 4.1],
      ['5-dry-cut', 6.2],
      ['6-wide', 9],
      ['7-glint', 10.2],
      ['7-ink', 11.05],
      ['8-ring', 11.7],
    ] as const) {
      await slow(0.6);
      await page.waitForFunction(
        (t) => {
          const there = Number(window.__canalBoat!.state().opening) >= t;
          if (there) window.__canalBoat!.setTimeScale!(0.01);
          return there;
        },
        at,
        { timeout: 120_000 },
      );
      await page.screenshot({ path: path.join(shots, `${beat}.jpg`) });
    }
    await slow(1);
    await page.waitForFunction(() => window.__canalBoat!.state().opening === null);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, '9-play.jpg') });
    expect(errors).toEqual([]);
  });
