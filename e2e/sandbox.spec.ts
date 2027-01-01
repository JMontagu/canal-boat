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
  undoButton: string;
  undoOpacity: number;
};
const state = (page: Page) => page.evaluate(() => window.__canalBoat!.state() as State);

test.beforeEach(async ({ page }) => {
  // Keep contour ink on so screenshots show it, and use the default seed.
  await page.addInitScript(() => {
    localStorage.setItem(
      'canal-boat-alpha-config',
      JSON.stringify({ opening: { play: false }, contours: { alwaysOn: true }, map: { seed: 7 } }),
    );
  });
  await page.goto('/');
  // The game takes no input until the loading screen fades.
  await page.waitForFunction(
    () => window.__canalBoat !== undefined && !document.getElementById('loading'),
  );
});

test('look-and-feel AC-7: plays a full run: dig the route, open the lock, the boat docks', async ({
  page,
}) => {
  await shot(page, '01-start');
  const start = await state(page);

  await page.evaluate(() => window.__canalBoat!.digRoute(0.5));
  await page.waitForTimeout(500);
  await shot(page, '02-mid-dig');
  await page.evaluate(() => window.__canalBoat!.digRoute());
  expect((await state(page)).pathLength).toBeGreaterThan(start.pathLength);

  await page.evaluate(() => window.__canalBoat!.toggleLock());
  await page.waitForTimeout(3000);
  await shot(page, '03-water-filling');
  await page.waitForFunction(() => window.__canalBoat!.state().docked === true, undefined, {
    timeout: 90_000,
  });
  await shot(page, '04-boat-at-dock');

  const end = await state(page);
  // The whole canal is wet, and the water runs on into the outflow canal beyond the dock.
  expect(end.wetCount).toBeGreaterThanOrEqual(end.pathLength);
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

test('survey AC-27, AC-28: no hint, and the scrap in the corner closes the weir', async ({
  page,
}) => {
  await expect(page.locator('#hint')).toHaveCount(0);
  const button = page.locator('.undo-button');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__canalBoat!.state().undoOpacity === 1);
  const box = (await button.boundingBox())!;
  expect(box.x).toBeLessThan(20);
  expect(page.viewportSize()!.height - box.y - box.height).toBeLessThan(20);
  const open = await state(page);
  await button.click();
  const after = await state(page);
  expect(after.lock).toBe('draining');
  expect(after.pathLength).toBe(open.pathLength);
});

test('survey AC-31, AC-32: the mouse presses the ring, and can back out', async ({ page }) => {
  const ring = (await page.evaluate(() => window.__canalBoat!.ringOnScreen()))!;
  const press = async (backOut: () => Promise<void>) => {
    await page.mouse.move(ring.x, ring.y);
    await page.mouse.down();
    await backOut();
    await page.mouse.up();
    return (await state(page)).phase;
  };
  const backOuts = [
    () => page.mouse.move(ring.x + 200, ring.y),
    () => page.keyboard.press('Escape'),
    async () => {
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
    },
  ];
  for (const backOut of backOuts) expect(await press(backOut)).toBe('idle');
  await page.mouse.move(ring.x, ring.y);
  await page.mouse.down();
  expect((await state(page)).phase).toBe('idle');
  await page.mouse.up();
  expect((await state(page)).phase).toBe('surveying');
  const bed = (await page.evaluate(() => window.__canalBoat!.ringOnScreen()))!;
  for (const backOut of backOuts.slice(1)) {
    await page.mouse.move(bed.x, bed.y);
    await page.mouse.down();
    await backOut();
    await page.mouse.up();
    expect((await state(page)).phase).toBe('surveying');
  }
  await page.mouse.move(bed.x, bed.y);
  await page.mouse.down();
  await page.mouse.up();
  expect((await state(page)).phase).toBe('idle');
});

test('survey AC-18: a click places the line, and its seal or a second click approves it', async ({
  page,
}) => {
  type At = { x: number; y: number };
  const ring = () => page.evaluate(() => window.__canalBoat!.ringOnScreen() as At);
  const seal = () => page.evaluate(() => window.__canalBoat!.sealOnScreen() as At);
  const click = async (p: At) => {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
  };
  const out = await page.evaluate(() => {
    const { route } = window.__canalBoat!.points();
    return [8, 12].map((i) => window.__canalBoat!.toScreen(route[i]!.x, route[i]!.z));
  });
  for (const byWax of [true, false]) {
    await click(await ring());
    await click(out[0]!);
    expect((await state(page)).phase).toBe('surveying');
    expect(await seal()).not.toBeNull();
    // Elsewhere places it there instead.
    const first = await seal();
    await click(out[1]!);
    expect((await state(page)).phase).toBe('surveying');
    const second = await seal();
    expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThan(10);
    await shot(page, '11-placed-line');
    await click(byWax ? second : out[1]!);
    expect((await state(page)).phase).not.toBe('surveying');
    await page.waitForFunction(() => window.__canalBoat!.state().phase === 'idle', undefined, {
      timeout: 60_000,
    });
    await page.evaluate(() => window.__canalBoat!.undoAll());
  }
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

test.describe('on a phone-sized touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  type Touch = { x: number; y: number };
  type Phone = State & {
    touchHeld: boolean;
    camera: { distance: number; azimuth: number; x: number; z: number };
  };
  const phone = (page: Page) => page.evaluate(() => window.__canalBoat!.state() as Phone);
  const onScreen = (page: Page, p: { x: number; z: number }) =>
    page.evaluate(([x, z]) => window.__canalBoat!.toScreen(x as number, z as number), [p.x, p.z]);

  /** Real touch events through the browser, so the game sees touch pointers. */
  async function fingers(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Touch[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })),
      });
    return {
      tap: async (p: Touch) => {
        // Without waiting for the page in between: a slow frame would make it a long press.
        await Promise.all([send('touchStart', [p]), send('touchEnd', [])]);
        await page.waitForTimeout(50);
      },
      slide: async (from: Touch, to: Touch, steps = 8) => {
        await send('touchStart', [from]);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          await send('touchMove', [
            { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t },
          ]);
        }
        await send('touchEnd', []);
        await page.waitForTimeout(50);
      },
      pinch: async (c: Touch, from: number, to: number, steps = 8) => {
        const pair = (r: number): Touch[] => [
          { x: c.x - r, y: c.y },
          { x: c.x + r, y: c.y },
        ];
        await send('touchStart', pair(from));
        for (let i = 1; i <= steps; i++)
          await send('touchMove', pair(from + ((to - from) * i) / steps));
        await send('touchEnd', []);
        await page.waitForTimeout(50);
      },
    };
  }

  test('survey AC-10, AC-14: tap the canal end, aim by sliding and tapping, tap the stake to dig', async ({
    page,
  }) => {
    const touch = await fingers(page);
    const pts = await page.evaluate(() => window.__canalBoat!.points());
    const start = await phone(page);
    const end = (await page.evaluate(() => window.__canalBoat!.ringOnScreen()))!;
    // A tap away from the end starts nothing.
    await touch.tap({ x: end.x + 80, y: end.y });
    expect((await phone(page)).phase).toBe('idle');
    await touch.tap(end);
    expect((await phone(page)).phase).toBe('surveying');
    expect((await phone(page)).touchHeld).toBe(true);
    // Slide to aim, then tap a spot along the route, and tap it again to approve.
    const aim = await onScreen(page, pts.route[10]!);
    await touch.slide({ x: end.x, y: end.y + 40 }, { x: aim.x, y: aim.y + 60 });
    const slid = await phone(page);
    expect(slid.phase).toBe('surveying');
    expect(slid.flags).toBeGreaterThan(0);
    // Another spot: a tap where the slide left the stake would approve the line.
    const spot = await onScreen(page, pts.route[16]!);
    await touch.tap(spot);
    expect((await phone(page)).phase).toBe('surveying');
    await touch.tap(await page.evaluate(() => window.__canalBoat!.sealOnScreen()!));
    expect(['clearing', 'digging']).toContain((await phone(page)).phase);
    expect((await phone(page)).touchHeld).toBe(false);
    await page.waitForFunction(
      (n) => window.__canalBoat!.state().pathLength > (n as number),
      start.pathLength,
      { timeout: 30_000 },
    );
  });

  test('camera-and-controls AC-7, AC-10: a pinch zooms and a one-finger drag pans', async ({
    page,
  }) => {
    const touch = await fingers(page);
    const before = (await phone(page)).camera;
    await touch.pinch({ x: 195, y: 500 }, 40, 120);
    const zoomed = (await phone(page)).camera;
    expect(zoomed.distance).toBeLessThan(before.distance * 0.6);
    await touch.slide({ x: 120, y: 600 }, { x: 260, y: 480 });
    const panned = await phone(page);
    expect(Math.hypot(panned.camera.x - zoomed.x, panned.camera.z - zoomed.z)).toBeGreaterThan(1);
    expect(panned.phase).toBe('idle');
  });
});

/** The game's opening view with contour ink at this strength, and nothing in it that moves. */
async function openingView(page: Page, interval: number, opacity: number): Promise<string> {
  await page.addInitScript(
    (contours) => {
      localStorage.setItem(
        'canal-boat-alpha-config',
        JSON.stringify({
          opening: { play: false },
          contours: { alwaysOn: true, ...contours },
          map: { seed: 7 },
          look: { cloudSpeed: 0 },
          nature: { grassDensity: 0 },
        }),
      );
    },
    { interval, opacity },
  );
  await page.goto('/');
  await page.waitForFunction(
    () => window.__canalBoat !== undefined && !document.getElementById('loading'),
  );
  return (await page.screenshot()).toString('base64');
}

for (const interval of [1, 0.75, 0.4]) {
  test(`look-and-feel AC-22: contours every ${interval} leave level ground clear of ink`, async ({
    page,
  }) => {
    const plain = await openingView(page, interval, 0);
    const inked = await openingView(page, interval, 1);
    const changed = await page.evaluate(
      async ([a, b]) => {
        const pixels = async (png: string) => {
          const img = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${png}`)).blob(),
          );
          const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(0, 0, img.width, img.height);
        };
        const [p, q] = [await pixels(a!), await pixels(b!)];
        /** The share of a box of the view that the ink changes. */
        const share = (x0: number, y0: number, x1: number, y1: number) => {
          let n = 0;
          for (let y = y0; y < y1; y++)
            for (let x = x0; x < x1; x++) {
              const i = (y * p.width + x) * 4;
              const by = [0, 1, 2].map((c) => Math.abs(p.data[i + c]! - q.data[i + c]!));
              if (Math.max(...by) > 12) n++;
            }
          return n / ((x1 - x0) * (y1 - y0));
        };
        // The pad beside the lock is dead level at height 6, a multiple of every interval here.
        const { lock } = window.__canalBoat!.points();
        const pad = [
          [-3, 2.5],
          [-3, 3.5],
          [-3, -2.5],
          [-3, -3.5],
        ].map(([dx, dz]) => {
          const s = window.__canalBoat!.toScreen(lock.x + dx!, lock.z + dz!);
          const [x, y] = [Math.round(s.x), Math.round(s.y)];
          return share(x - 4, y - 4, x + 5, y + 5);
        });
        return { pad, view: share(0, 0, p.width, p.height) };
      },
      [plain, inked],
    );
    expect(Math.max(...changed.pad)).toBe(0);
    // The rolling land round it keeps its contours.
    expect(changed.view).toBeGreaterThan(0.005);
  });
}
