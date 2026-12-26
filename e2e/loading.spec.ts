import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';

// The loading screen (look-and-feel AC-19 to AC-21), on the built file. A small server sends the
// page as far as the game's code and holds back the rest, as a slow download would.

const DIST = 'test-results/loading-dist';
let server: http.Server;
let url = '';
/** Send the rest of every page being held. */
let release = (): void => {};

test.beforeAll(async () => {
  execFileSync('npx', ['vite', 'build', '--outDir', DIST, '--logLevel', 'error']);
  const html = fs.readFileSync(`${DIST}/index.html`, 'utf8');
  const code = html.indexOf('<script');
  expect(code).toBeGreaterThan(0);
  const held: http.ServerResponse[] = [];
  release = () => held.splice(0).forEach((res) => res.end(html.slice(code)));
  server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.write(html.slice(0, code));
    held.push(res);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});

type Seen = {
  /** When the loading screen started to fade, and how many colours the world showed then. */
  fadeAt?: number;
  colours?: number;
  /** When the opening hint started to go. */
  hintGoneAt?: number;
};
const seen = (page: Page) =>
  page.evaluate(() => (window as unknown as { seen: Seen }).seen) as Promise<Seen>;

/**
 * Open the page as far as the game's code. `fade` is `look.loadingFade`. With `busy`, the browser
 * is held up for that many milliseconds as the game starts, after logging "busy", as building a
 * big map would.
 */
async function open(page: Page, { fade = 0.6, busy = 0 } = {}) {
  await page.addInitScript(
    ([loadingFade, hold]) => {
      localStorage.setItem(
        'canal-boat-alpha-config',
        JSON.stringify({ map: { seed: 7 }, look: { loadingFade } }),
      );
      const out: Seen = {};
      (window as unknown as { seen: Seen }).seen = out;
      const getItem = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k) {
        Storage.prototype.getItem = getItem;
        console.log('busy');
        for (const t = performance.now(); performance.now() - t < hold!;);
        return getItem.call(this, k);
      };
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.id === 'loading') {
          out.fadeAt = performance.now();
          // The world as drawn, sampled down: an empty view is one colour.
          const small = document.createElement('canvas');
          small.width = small.height = 32;
          const ctx = small.getContext('2d')!;
          ctx.drawImage(document.querySelector('#app canvas') as HTMLCanvasElement, 0, 0, 32, 32);
          out.colours = new Set(new Uint32Array(ctx.getImageData(0, 0, 32, 32).data.buffer)).size;
          const hint = document.getElementById('hint')!;
          new MutationObserver(() => {
            out.hintGoneAt ??= performance.now();
          }).observe(hint, { attributes: true, attributeFilter: ['class'] });
        }
        return animate.apply(this, args);
      };
    },
    [fade, busy],
  );
  await page.goto(url, { waitUntil: 'commit' });
  await expect(page.locator('#loading')).toBeVisible();
}

const started = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { seen: Seen }).seen.fadeAt !== undefined);
/** Wait for the loading screen to be gone, however slowly the software renderer gets there. */
const gone = (page: Page) => page.waitForFunction(() => !document.getElementById('loading'));
const state = (page: Page) => page.evaluate(() => window.__canalBoat!.state());

test('look-and-feel AC-19: the loading screen shows before the game has downloaded', async ({
  page,
}) => {
  await open(page);
  const screen = page.locator('#loading');
  await expect(screen).toHaveText('Loading...');
  expect(await page.evaluate(() => typeof window.__canalBoat)).toBe('undefined');
  for (const size of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    expect(await screen.boundingBox()).toEqual({ x: 0, y: 0, ...size });
    await page.screenshot({ path: `e2e/screenshots/10-loading-${size.width}.png` });
    // Nothing else on the page shows over it.
    const onTop = await page.evaluate(
      ({ width, height }) =>
        [
          [1, 1],
          [width - 2, 1],
          [width / 2, height / 2],
          [20, height - 14],
        ].every(([x, y]) => document.elementFromPoint(x!, y!)?.id === 'loading'),
      size,
    );
    expect(onTop).toBe(true);
  }
});

test('look-and-feel AC-20: it fades once the world is drawn, and leaves nothing behind', async ({
  page,
}) => {
  await open(page);
  release();
  await started(page);
  expect((await seen(page)).colours).toBeGreaterThan(50);
  await gone(page);
  const top = await page.evaluate(
    () => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.tagName,
  );
  expect(top).toBe('CANVAS');
  // Regenerating the map does not bring it back.
  await page.keyboard.press('Backquote');
  await page.getByRole('button', { name: 'Regenerate map' }).click();
  await expect(page.locator('#loading')).toHaveCount(0);
});

test('look-and-feel AC-20: a fade of 0 takes it away at once', async ({ page }) => {
  await open(page, { fade: 0 });
  release();
  await gone(page);
  expect((await seen(page)).fadeAt).toBeUndefined();
});

test('look-and-feel AC-21: input during loading does nothing, then or later', async ({ page }) => {
  await open(page, { busy: 1500 });
  const { width, height } = page.viewportSize()!;
  const cdp = await page.context().newCDPSession(page);
  /** Press keys and click over the middle, without waiting for the page to take them. */
  const meddle = () => {
    const sent: Promise<unknown>[] = [];
    for (const [code, key, vk] of [
      ['Space', ' ', 32],
      ['Backquote', '`', 192],
    ] as const)
      for (const type of ['keyDown', 'keyUp'] as const)
        sent.push(
          cdp.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk }),
        );
    for (const type of ['mousePressed', 'mouseReleased'] as const)
      sent.push(
        cdp.send('Input.dispatchMouseEvent', {
          type,
          x: width / 2,
          y: height / 2,
          button: 'left',
          clickCount: 1,
        }),
      );
    return Promise.all(sent);
  };
  await meddle();
  // And again while the browser is too busy to deliver it, so it arrives late.
  const busy = page.waitForEvent('console', (m) => m.text() === 'busy');
  release();
  await busy;
  await meddle();
  await gone(page);
  await expect(page.locator('#panel')).toBeHidden();
  const s = await state(page);
  expect(s.lock).toBe('closed');
  expect(s.phase).toBe('idle');
});

test('look-and-feel AC-21: the game can be played as the fade starts, and the hint has its full time', async ({
  page,
}) => {
  await open(page, { fade: 60 });
  await page.waitForTimeout(3000);
  release();
  await started(page);
  await page.keyboard.press('Space');
  expect((await state(page)).lock).not.toBe('closed');
  await page.keyboard.press('Space');
  // A click at the canal end, through the fading screen, picks it up.
  await page.waitForFunction(() => window.__canalBoat!.state().lock === 'closed');
  const end = await page.evaluate(() => {
    const p = window.__canalBoat!.points().end!;
    return window.__canalBoat!.toScreen(p.x, p.z);
  });
  await page.mouse.click(end.x, end.y);
  expect((await state(page)).phase).toBe('surveying');
  await expect(page.locator('#loading')).toHaveCount(1);
  await page.waitForFunction(
    () => (window as unknown as { seen: Seen }).seen.hintGoneAt !== undefined,
  );
  const { fadeAt, hintGoneAt } = await seen(page);
  expect(hintGoneAt! - fadeAt!).toBeGreaterThanOrEqual(8990);
});
