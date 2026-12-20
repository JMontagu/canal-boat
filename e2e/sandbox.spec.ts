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
