import { chromium, type Browser, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, preview } from 'vite';
import { inbox } from './benchInbox.ts';
import { profile } from './benchProfile.ts';
import { compareFigures, type ViewFigures } from './figures.ts';
import type { ImageDiff } from './types.ts';

// Measures the frame time of the six views in "Smooth on a phone" (specs/systems/look-and-feel.md),
// in the built game.
//
//   npm run bench                     measure on this computer, in a real browser window
//   npm run bench -- phone            serve the measuring page, and print the address to open
//   npm run bench -- figures <a> <b>  compare two results, before and after a change
//   npm run bench -- profile <view> [function]  time the parts of a view, and what is in a function
//   npm run bench -- stills           save the six views held still (software renderer, headless)
//   npm run bench -- compare <a> <b>  compare two folders of stills
//
// Results go in bench-out/<commit>.json and bench-out/stills/<commit>/. To measure a change, run it
// on the branch before and the branch after. A phone's results come back here by themselves. How to
// use all this together: .claude/skills/performance-review. BENCH_FRAMES sets how many frames each pass measures.

const VIEWS = ['opening', 'woods', 'out', 'survey', 'digging', 'canal'];
const OUT = path.resolve('bench-out');
const PORT = Number(process.env.BENCH_PORT ?? 4174);
/** The window measured in: the size and density the earlier figures in TODO.md used. */
const WINDOW = { width: 1440, height: 900 };
const SOFTWARE = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

type Report = {
  device: string;
  screen: string;
  views: { view: string; onTime: number; typical: number; slowest: number; cpu: number }[] &
    Record<string, unknown>[];
};
type BenchState = { held: string | null; reports: Report[]; error: string | null };

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();
const changed = git('status', '--porcelain', '--', 'src', 'index.html') !== '';
const label = `${git('rev-parse', '--short', 'HEAD')}${changed ? '-changed' : ''}`;

/** Build the game and serve it. */
async function serve(host: boolean): Promise<{ close: () => Promise<void> }> {
  await build({ logLevel: 'warn' });
  return preview({
    logLevel: 'warn',
    plugins: host ? [inbox(OUT, label)] : [],
    preview: { port: PORT, strictPort: true, host },
  });
}

const launch = (args: string[], headless: boolean): Promise<Browser> =>
  chromium.launch({ headless, args, executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });

/** Wait for the bench page, failing with its own message if it stopped. */
async function benchState(page: Page, done: 'held' | 'report'): Promise<BenchState> {
  await page.waitForFunction(
    (what) => {
      const b = (window as unknown as { __bench?: BenchState }).__bench;
      return b && (b.error || (what === 'held' ? b.held : b.reports.length > 0));
    },
    done,
    { timeout: 1_200_000, polling: 500 },
  );
  const state = await page.evaluate(() => (window as unknown as { __bench: BenchState }).__bench);
  if (state.error) throw new Error(state.error);
  return state;
}

async function measure(): Promise<void> {
  const server = await serve(false);
  // A window of its own on the real graphics chip, never throttled for being behind another.
  const browser = await launch(
    ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'],
    false,
  );
  try {
    const page = await browser.newPage({ viewport: WINDOW, deviceScaleFactor: 2 });
    const frames = process.env.BENCH_FRAMES ? `&frames=${process.env.BENCH_FRAMES}` : '';
    await page.goto(`http://localhost:${PORT}/?bench&label=${label}${frames}`);
    const report = (await benchState(page, 'report')).reports[0] as Report;
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, `${label}.json`);
    fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\n${label}: ${report.device}, ${report.screen}. Times in milliseconds.`);
    console.table(
      Object.fromEntries(
        report.views.map((v) => [
          v.view,
          {
            'on time %': Math.floor(v.onTime * 1000) / 10,
            typical: Number(v.typical.toFixed(2)),
            slowest: Number(v.slowest.toFixed(2)),
            cpu: Number(v.cpu.toFixed(2)),
            calls: (v as Record<string, unknown>).calls,
            triangles: (v as Record<string, unknown>).triangles,
          },
        ]),
      ),
    );
    console.log(`Saved in ${path.relative('.', file)}`);
    if (/swiftshader|llvmpipe|software/i.test(report.device)) {
      console.error('This is a software renderer: its figures say nothing about a real screen.');
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await server.close();
  }
}

async function phone(): Promise<void> {
  await serve(true);
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => `http://${a?.address}:${PORT}/?bench&send&label=${label}`);
  console.log('\nOn the phone, on the same Wi-Fi, held upright, Low Power Mode off, open:\n');
  for (const a of addresses) console.log(`  ${a}`);
  console.log('\nTo time the parts of one view instead, add its name, as in &parts=digging.');
  console.log('The results come back here by themselves.');
  console.log('\nPress Ctrl+C here when you are done.');
}

async function stills(): Promise<void> {
  const server = await serve(false);
  const browser = await launch(SOFTWARE, true);
  const dir = path.join(OUT, 'stills', label);
  fs.mkdirSync(dir, { recursive: true });
  try {
    await Promise.all(
      VIEWS.map(async (view) => {
        const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
        await page.goto(`http://localhost:${PORT}/?bench&hold=${view}`);
        await benchState(page, 'held');
        await page.screenshot({ path: path.join(dir, `${view}.png`) });
        await page.close();
      }),
    );
  } finally {
    await browser.close();
    await server.close();
  }
  console.log(`Saved in ${path.relative('.', dir)}`);
}

/**
 * Compare two pictures of the same size. A pixel counts as changed when a colour differs by more
 * than `tolerance` in 255, and as thick when every pixel round it changed too: a changed edge is
 * thin, and a changed surface is not.
 */
async function diff(page: Page, a: string, b: string, tolerance: number): Promise<ImageDiff> {
  const data = (f: string) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  return page.evaluate(
    async ([urlA, urlB, tol]) => {
      const pixels = async (url: string) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = new OffscreenCanvas(img.width, img.height);
        const ctx = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, img.width, img.height);
      };
      const [p, q] = [await pixels(urlA), await pixels(urlB)];
      if (p.width !== q.width || p.height !== q.height) throw new Error('sizes differ');
      const { width: w, height: h } = p;
      const off = new Uint8Array(w * h);
      let changed = 0;
      let most = 0;
      for (let i = 0; i < w * h; i++) {
        let d = 0;
        for (let k = 0; k < 3; k++)
          d = Math.max(d, Math.abs((p.data[i * 4 + k] ?? 0) - (q.data[i * 4 + k] ?? 0)));
        most = Math.max(most, d);
        if (d > tol) {
          off[i] = 1;
          changed++;
        }
      }
      let thick = 0;
      for (let y = 1; y < h - 1; y++)
        for (let x = 1; x < w - 1; x++) {
          let all = 1;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) all &= off[(y + dy) * w + x + dx] ?? 0;
          thick += all;
        }
      return { pixels: w * h, changed, thick, most };
    },
    [data(a), data(b), tolerance] as const,
  );
}

async function compare(a: string, b: string): Promise<void> {
  const browser = await launch([], true);
  try {
    const page = await browser.newPage();
    const rows: Record<string, unknown> = {};
    let same = true;
    for (const view of VIEWS) {
      const d = await diff(page, path.join(a, `${view}.png`), path.join(b, `${view}.png`), 8);
      rows[view] = { 'changed %': Number(((d.changed / d.pixels) * 100).toFixed(3)), ...d };
      if (d.thick > 0) same = false;
    }
    console.table(rows);
    console.log(same ? 'The same but for thin edges.' : 'Some surfaces changed: look at them.');
    if (!same) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

function figures(a: string, b: string): void {
  const views = (file: string): ViewFigures[] =>
    (JSON.parse(fs.readFileSync(file, 'utf8')) as { views: ViewFigures[] }).views;
  const { rows, slower } = compareFigures(views(a), views(b));
  console.table(rows);
  console.log(slower.length ? `Slower: ${slower.join('; ')}.` : 'Nothing is slower.');
  if (slower.length) process.exitCode = 1;
}

const [mode, a, b] = process.argv.slice(2);
if (!mode) await measure();
else if (mode === 'phone') await phone();
else if (mode === 'stills') await stills();
else if (mode === 'compare' && a && b) await compare(a, b);
else if (mode === 'figures' && a && b) figures(a, b);
else if (mode === 'profile' && a) await profile(a, b, label, OUT);
else throw new Error(`bench: unknown command ${mode}; see the top of qa/bench.ts`);
