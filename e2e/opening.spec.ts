import { expect, test, type Page } from '@playwright/test';

// The opening (specs/systems/opening.md), as it plays at page load.

type At = { x: number; y: number };
type State = {
  phase: string;
  opening: number | null;
  comingDown: boolean;
  seal: boolean;
  surveyEnd: { x: number; z: number } | null;
};
const state = (page: Page) => page.evaluate(() => window.__canalBoat!.state() as State);
const scale = (page: Page, n: number) =>
  page.evaluate((times) => window.__canalBoat!.setTimeScale(times), n);
/** Where the line's end, the ring and the seal are on screen, all in the same frame. */
const look = (page: Page) =>
  page.evaluate(() => {
    const game = window.__canalBoat!;
    const end = game.state().surveyEnd as { x: number; z: number } | null;
    return {
      line: end && game.toScreen(end.x, end.z),
      ring: game.ringOnScreen(),
      seal: game.sealOnScreen(),
    };
  });
const apart = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

/** Play an opening hurried along, up to where the player can begin, with a slow coming down. */
async function begin(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      JSON.stringify({
        map: { seed: 7 },
        opening: { hold: 0.1, boatTime: 1, rise: 1, glintTime: 0.5, ringFade: 0.1, comeDown: 40 },
      }),
    );
  });
  await page.goto('/');
  await page.waitForFunction(
    () => document.getElementById('loading')?.textContent?.includes('start') ?? false,
  );
  await page.keyboard.press('Enter');
  await scale(page, 8);
  await page.waitForFunction(() => window.__canalBoat!.state().opening === null);
  await scale(page, 1);
}

/** Wait until the coming camera has moved the ring by `by` pixels on the screen. */
async function landMoves(page: Page, by = 15) {
  const was = (await look(page)).ring!;
  await expect
    .poll(async () => apart((await look(page)).ring!, was), { timeout: 30_000 })
    .toBeGreaterThan(by);
  expect((await state(page)).comingDown).toBe(true);
}

/** Let the camera get on with it, and see that it arrives. */
async function arrives(page: Page) {
  await scale(page, 16);
  await page.waitForFunction(() => window.__canalBoat!.state().comingDown === false);
}

test('opening AC-22: the mouse aims, places, cancels and approves as the camera comes down', async ({
  page,
}) => {
  await begin(page);
  const click = async (p: At) => {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
  };
  await click((await look(page)).ring!);
  expect(await state(page)).toMatchObject({ phase: 'surveying', comingDown: true });

  // The line stays under a still cursor as the land moves beneath it.
  const aim = { x: 640, y: 330 };
  await page.mouse.move(aim.x, aim.y);
  for (let i = 0; i < 2; i++) {
    await landMoves(page);
    expect(apart((await look(page)).line!, aim)).toBeLessThan(12);
  }

  // Cancelling doesn't stop the camera, nor start it again.
  await page.keyboard.press('Escape');
  expect(await state(page)).toMatchObject({ phase: 'idle', comingDown: true });
  await landMoves(page);

  // A still press on the ring counts, though the ring moves away beneath it.
  const ring = (await look(page)).ring!;
  await page.mouse.move(ring.x, ring.y);
  await page.mouse.down();
  await landMoves(page, 40);
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ phase: 'surveying', comingDown: true });

  // Placed, the line lies still on the land, and a press on its seal approves it.
  await click(aim);
  expect(await state(page)).toMatchObject({ seal: true, comingDown: true });
  const placed = (await state(page)).surveyEnd;
  await landMoves(page);
  expect((await state(page)).surveyEnd).toEqual(placed);
  await click((await look(page)).seal!);
  const approved = await state(page);
  expect(['clearing', 'digging']).toContain(approved.phase);
  expect(approved.comingDown).toBe(true);
  await arrives(page);
});

test.describe('on a phone held upright', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('opening AC-22: a finger aims, places and approves as the camera comes down', async ({
    page,
  }) => {
    await begin(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at: At[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: at.map((p) => ({ x: p.x, y: p.y, id: 0 })),
      });
    const tap = async (p: At) => {
      await Promise.all([touch('touchStart', [p]), touch('touchEnd', [])]);
      await page.waitForTimeout(50);
    };
    await tap((await look(page)).ring!);
    expect(await state(page)).toMatchObject({ phase: 'surveying', comingDown: true });

    // Slide to aim and hold the finger there: the line stays just above it.
    const lift = 60;
    const aim = { x: 205, y: 340 };
    await touch('touchStart', [{ x: 190, y: 520 }]);
    for (const y of [480, 440, 420]) await touch('touchMove', [{ x: 200, y }]);
    await touch('touchMove', [{ x: aim.x, y: aim.y + lift }]);
    for (let i = 0; i < 2; i++) {
      await landMoves(page);
      expect(apart((await look(page)).line!, aim)).toBeLessThan(12);
    }
    await touch('touchEnd', []);
    await expect.poll(async () => (await state(page)).seal).toBe(true);
    expect((await state(page)).comingDown).toBe(true);

    await tap((await look(page)).seal!);
    const approved = await state(page);
    expect(['clearing', 'digging']).toContain(approved.phase);
    expect(approved.comingDown).toBe(true);
    await arrives(page);
  });
});
