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

const menu = (page: Page) => page.getByRole('button', { name: 'Start game' });
/** Has the opening's clock started? */
const playing = (page: Page) =>
  page.waitForFunction(() => Number(window.__canalBoat!.state().opening) > 0);

/** Wait for the start menu, start the game from it, and wait for the opening to start. */
async function start(page: Page) {
  await menu(page).waitFor();
  await page.keyboard.press('Enter');
  await playing(page);
}

/** Keep these settings of the opening for every page load. */
const set = (page: Page, opening: Record<string, number> = {}) =>
  page.addInitScript((o) => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      JSON.stringify({ map: { seed: 7 }, opening: o }),
    );
  }, opening);

/** Play an opening hurried along, up to where the player can begin, with a slow coming down. */
async function begin(page: Page) {
  await set(page, {
    hold: 0.1,
    boatTime: 1,
    rise: 1,
    glintTime: 0.5,
    ringFade: 0.1,
    comeDown: 40,
  });
  await page.goto('/');
  await start(page);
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

/** Every word on the page that can be seen, but the development FPS readout. */
const words = (page: Page) =>
  page.evaluate(() => {
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out: string[] = [];
    while (texts.nextNode()) {
      const text = texts.currentNode.textContent!.trim();
      const el = texts.currentNode.parentElement!;
      const shows = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (text && shows && el.id !== 'fps') out.push(text);
    }
    return out;
  });
/** Count the sound engines the page makes: none may start before a press. */
const countSound = (page: Page) =>
  page.addInitScript(() => {
    const counted = window as unknown as { sounds: number };
    counted.sounds = 0;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        counted.sounds++;
      }
    };
  });
const sounds = (page: Page) =>
  page.evaluate(() => (window as unknown as { sounds: number }).sounds);
/** The middle of the button, and of the seal above it. */
async function menuAt(page: Page) {
  await menu(page).waitFor();
  const box = (await menu(page).boundingBox())!;
  const button = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  return { button, seal: { x: button.x, y: box.y - 84 }, beside: { x: box.x - 60, y: button.y } };
}

test('opening AC-1, AC-12: the start menu starts the game when let go on, and then no words show', async ({
  page,
}) => {
  await set(page, { hold: 0.5 });
  await countSound(page);
  await page.goto('/');
  const { button, seal, beside } = await menuAt(page);
  expect(await words(page)).toEqual(['Start game']);
  const waits = async () => {
    await page.waitForTimeout(700);
    expect((await state(page)).opening).toBe(0);
    expect(await sounds(page)).toBe(0);
    await expect(menu(page)).toBeVisible();
  };

  // The page beside the menu does nothing, and a press that slides off it is given up.
  await page.mouse.click(beside.x, beside.y);
  for (const on of [button, seal]) {
    await page.mouse.move(on.x, on.y);
    await page.mouse.down();
    await page.mouse.move(beside.x, beside.y);
    await page.mouse.up();
  }
  await waits();

  await page.mouse.move(seal.x, seal.y);
  await page.mouse.down();
  await waits();
  await page.mouse.up();
  expect(await sounds(page)).toBe(1);
  await playing(page);
  await page.waitForFunction(() => !document.getElementById('loading'));

  // To the end, nothing lies over the world.
  await scale(page, 2);
  while ((await state(page)).opening !== null) {
    expect(await words(page)).toEqual([]);
    await expect(page.locator('.undo-button')).toBeHidden();
    await page.waitForTimeout(150);
  }
  expect(await state(page)).toMatchObject({ phase: 'idle', comingDown: false });
});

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

/** What a stray press could change. */
const touched = (page: Page) =>
  page.evaluate(() => {
    const { phase, lock, camera, comingDown, pathLength } = window.__canalBoat!.state();
    return { phase, lock, camera, comingDown, pathLength };
  });
/** Wait for a skip to end the opening, long before it would have ended by itself. */
async function isOver(page: Page) {
  const last = await page.waitForFunction(() => {
    const at = window.__canalBoat!.state().opening as number | null;
    const seen = window as unknown as { lastSeen?: number };
    if (at !== null) seen.lastSeen = at;
    return at === null && { lastSeen: seen.lastSeen ?? 0 };
  });
  expect(((await last.jsonValue()) as { lastSeen: number }).lastSeen).toBeLessThan(6);
}

test('opening AC-9, AC-11: a press or key skips it and does nothing else, at every page load', async ({
  page,
}) => {
  await set(page);
  await page.goto('/');
  await start(page);
  // Held until after the opening is over, and let go on the ring.
  await page.mouse.move(640, 400);
  await page.mouse.down();
  await isOver(page);
  const skipped = await touched(page);
  expect(skipped).toMatchObject({ phase: 'idle', comingDown: false });
  const ring = (await look(page)).ring!;
  await page.mouse.move(ring.x, ring.y);
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(await touched(page)).toEqual(skipped);

  // It plays again when the page is loaded again. Space, which opens the weir in play, skips it.
  await page.reload();
  await start(page);
  expect((await state(page)).opening).not.toBeNull();
  await page.keyboard.down('Space');
  await isOver(page);
  await page.keyboard.down('Space');
  await page.keyboard.up('Space');
  await page.waitForTimeout(300);
  expect(await touched(page)).toEqual(skipped);

  // A new map doesn't play it, and its first survey moves no camera.
  await page.keyboard.press('Backquote');
  await page.getByRole('button', { name: 'Regenerate map' }).click();
  await page.keyboard.press('Backquote');
  expect((await state(page)).opening).toBeNull();
  await expect(page.locator('#loading')).toHaveCount(0);
  await expect.poll(async () => (await look(page)).ring).not.toBeNull();
  const fresh = (await look(page)).ring!;
  await page.mouse.move(fresh.x, fresh.y);
  await page.mouse.down();
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ phase: 'surveying', comingDown: false });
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

  test('opening AC-1: a tap on the seal starts it, and a tap beside the menu does not', async ({
    page,
  }) => {
    await set(page);
    await page.goto('/');
    const { seal } = await menuAt(page);
    await page.touchscreen.tap(195, 780);
    await page.waitForTimeout(700);
    expect((await state(page)).opening).toBe(0);
    await page.touchscreen.tap(seal.x, seal.y);
    await playing(page);
  });

  test('opening AC-9: a tap skips it and does nothing else, and the next one counts', async ({
    page,
  }) => {
    await set(page, { comeDown: 40 });
    await page.goto('/');
    await start(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchEnd', at: At[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map((p) => ({ ...p, id: 0 })) });
    await touch('touchStart', [{ x: 195, y: 600 }]);
    await isOver(page);
    const skipped = await touched(page);
    await touch('touchEnd', []);
    await page.waitForTimeout(300);
    expect(await touched(page)).toEqual(skipped);
    expect(skipped).toMatchObject({ phase: 'idle', comingDown: false });
    const ring = (await look(page)).ring!;
    await Promise.all([touch('touchStart', [ring]), touch('touchEnd', [])]);
    await page.waitForTimeout(50);
    expect(await state(page)).toMatchObject({ phase: 'surveying', comingDown: true });
  });
});
