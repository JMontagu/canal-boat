import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

/** The size of a contact sheet: three tiles across, two down. */
const SHEET = { width: 1440, height: 900 };
const out = path.resolve(process.env.STUDIO_OUT ?? 'studio-out');

test('studio contact sheets', async ({ page }) => {
  await page.setViewportSize(SHEET);
  await page.goto('/studio.html');
  await page.waitForFunction(() => window.__studioSubjects !== undefined);
  const all = (await page.evaluate(() => window.__studioSubjects)) ?? [];
  const asked =
    process.env.STUDIO?.split(',')
      .map((s) => s.trim())
      .filter(Boolean) ?? all;
  const unknown = asked.filter((id) => !all.includes(id));
  if (unknown.length > 0)
    throw new Error(`no studio subject ${unknown.join(', ')}; there are: ${all.join(', ')}`);
  mkdirSync(out, { recursive: true });
  for (const id of asked) {
    await page.goto(`/studio.html?subject=${id}&sheet`);
    await page.waitForFunction(() => window.__studioReady === true, undefined, { timeout: 60_000 });
    const file = path.join(out, `${id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    console.log(`studio: ${file}`);
  }
});

declare global {
  interface Window {
    __studioReady?: boolean;
    __studioSubjects?: string[];
  }
}
