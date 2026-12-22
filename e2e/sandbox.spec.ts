import { expect, test, type Page } from '@playwright/test';

const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/screenshots/${name}.png` });

type State = {
  phase: string;
  connected: boolean;
  flags: number;
  pathLength: number;
  lock: string;
  wetCount: number;
  boatS: number;
  docked: boolean;
  piles: number;
  undoButton: string;
  undoOpacity: number;
};
const state = (page: Page) => page.evaluate(() => window.__canalBoat!.state() as State);

test.beforeEach(async ({ page }) => {
  // Keep contour ink on so screenshots show it, and use the default seed.
  await page.addInitScript(() => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      JSON.stringify({ contours: { alwaysOn: true }, map: { seed: 7 } }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__canalBoat !== undefined);
});

test('plays a full run: dig the route, open the lock, the boat docks', async ({ page }) => {
  await shot(page, '01-start');
  const start = await state(page);

  await page.evaluate(() => window.__canalBoat!.digRoute(0.5));
  await page.waitForTimeout(500);
  await shot(page, '02-mid-dig');
  await page.evaluate(() => window.__canalBoat!.digRoute());
  expect((await state(page)).pathLength).toBeGreaterThan(start.pathLength);
  expect((await state(page)).piles).toBeGreaterThan(0);

  await page.evaluate(() => window.__canalBoat!.toggleLock());
  await page.waitForTimeout(3000);
  await shot(page, '03-water-filling');
  await page.waitForFunction(() => window.__canalBoat!.state().docked === true, undefined, {
    timeout: 90_000,
  });
  await shot(page, '04-boat-at-dock');

  const end = await state(page);
  expect(end.wetCount).toBe(end.pathLength);
});

test('survey, approve and watch the canal being dug', async ({ page }) => {
  const start = await state(page);
  const end = await page.evaluate(() => {
    const s = window.__canalBoat!;
    return s.state();
  });
  expect(end.phase).toBe('idle');
  // Aim a survey line out from the canal end along the first part of the route.
  const status = await page.evaluate(() => window.__canalBoat!.survey(-30, 10));
  expect(['ok', 'tooTight', 'blocked']).toContain(status);
  await shot(page, '07-survey-line');
  await page.evaluate(() => window.__canalBoat!.approve());
  await page.waitForTimeout(1500);
  await shot(page, '08-crew-digging');
  await page.waitForFunction(() => window.__canalBoat!.state().phase === 'idle', undefined, {
    timeout: 60_000,
  });
  expect((await state(page)).pathLength).toBeGreaterThanOrEqual(start.pathLength);
});

test('undo-redo AC-11: the undo button does what Z does, and never reaches the world', async ({
  page,
}) => {
  const button = page.locator('.undo-button');
  const start = await state(page);
  // Nothing to undo: the button is not there.
  await expect(button).toBeHidden();
  await page.evaluate(() => window.__canalBoat!.survey(-30, 10));
  // A survey in progress: the button shows, and a click cancels it, keeping the canal.
  await page.waitForFunction(() => window.__canalBoat!.state().undoOpacity === 1);
  await button.click();
  expect((await state(page)).phase).toBe('idle');
  expect((await state(page)).pathLength).toBe(start.pathLength);
  // A line approved: dimmed while the crew works, and a click then undoes nothing.
  await page.evaluate(() => window.__canalBoat!.survey(-30, 10));
  expect(await page.evaluate(() => window.__canalBoat!.approve())).toBe(true);
  await page.waitForFunction(() => window.__canalBoat!.state().undoButton === 'dim');
  await button.click();
  expect((await state(page)).phase).not.toBe('idle');
  await page.waitForFunction(() => window.__canalBoat!.state().phase === 'idle', undefined, {
    timeout: 60_000,
  });
  const dug = await state(page);
  expect(dug.pathLength).toBeGreaterThan(start.pathLength);
  expect(dug.undoButton).toBe('full');
  await page.waitForFunction(() => window.__canalBoat!.state().undoOpacity === 1);
  // Full: a click takes back the line, and starts no survey.
  await button.click();
  const after = await state(page);
  expect(after.pathLength).toBe(start.pathLength);
  expect(after.phase).toBe('idle');
  expect(after.lock).toBe('closed');
  await expect(button).toBeHidden();
  await shot(page, '09-undo-button');
});

test('a straight dig over the hill stalls at the crest', async ({ page }) => {
  await page.evaluate(() => window.__canalBoat!.digStraight());
  await page.evaluate(() => window.__canalBoat!.toggleLock());
  await page.waitForTimeout(8000);
  await shot(page, '05-stalled-at-crest');
  const s = await state(page);
  expect(s.wetCount).toBeLessThan(s.pathLength);
  expect(s.docked).toBe(false);
});

test('the tuning panel opens with the backtick key', async ({ page }) => {
  await page.keyboard.press('Backquote');
  await expect(page.locator('#panel')).toBeVisible();
  await shot(page, '06-tuning-panel');
});
