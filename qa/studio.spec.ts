import { test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** The size of a contact sheet: three tiles across, two down. */
const SHEET = { width: 1440, height: 900 };
const out = path.resolve(process.env.STUDIO_OUT ?? 'studio-out');
/** Extra settings for the studio's address, such as `waterRipple=0`. */
const extra = process.env.STUDIO_QUERY ? `&${process.env.STUDIO_QUERY}` : '';
/** A video's size, length in seconds and frames a second. */
const VIDEO = { width: 960, height: 540, seconds: 8, fps: 10 };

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
    await page.goto(`/studio.html?subject=${id}&sheet${extra}`);
    await page.waitForFunction(() => window.__studioReady === true, undefined, { timeout: 60_000 });
    const file = path.join(out, `${id}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
    console.log(`studio: ${file}`);
  }
});

// STUDIO_VIDEO=<camera ids> records each as studio-out/<subject>-<camera>.mp4. Needs ffmpeg.
test('studio videos', async ({ page }) => {
  const cameras = process.env.STUDIO_VIDEO?.split(',') ?? [];
  const id = process.env.STUDIO;
  test.skip(cameras.length === 0 || !id, 'set STUDIO and STUDIO_VIDEO to record');
  await page.setViewportSize(VIDEO);
  mkdirSync(out, { recursive: true });
  for (const camera of cameras) {
    await page.goto(`/studio.html?subject=${id}&video=${camera}${extra}`);
    await page.waitForFunction(() => window.__studioReady === true, undefined, { timeout: 60_000 });
    const frames = mkdtempSync(path.join(tmpdir(), 'studio-video-'));
    for (let i = 0; i < VIDEO.seconds * VIDEO.fps; i++) {
      await page.evaluate((dt) => window.__studioStep?.(dt), 1 / VIDEO.fps);
      await page.screenshot({ path: path.join(frames, `${String(i).padStart(4, '0')}.png`) });
    }
    const file = path.join(out, `${id}-${camera}.mp4`);
    execFileSync('ffmpeg', [
      ...['-y', '-loglevel', 'error', '-framerate', String(VIDEO.fps)],
      ...['-i', path.join(frames, '%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file],
    ]);
    rmSync(frames, { recursive: true });
    console.log(`studio: ${file}`);
  }
});

declare global {
  interface Window {
    __studioReady?: boolean;
    __studioSubjects?: string[];
    __studioStep?: (dt: number) => void;
  }
}
