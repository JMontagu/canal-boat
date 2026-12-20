import { defineConfig } from '@playwright/test';
import path from 'node:path';

// The QA playthrough. Environment:
//   QA_APP_DIR  checkout of the game to play (default: this repo). CI points it at the base branch
//               to record a baseline run with the same script.
//   QA_OUT      where run.json and screenshots go (default: qa-out/head)
//   QA_PORT     dev server port (default 5174, so it never reuses a `npm run dev` on 5173)
const port = Number(process.env.QA_PORT ?? 5174);
const appDir = path.resolve(process.env.QA_APP_DIR ?? '.');

export default defineConfig({
  testDir: '.',
  testMatch: 'playthrough.spec.ts',
  // GitHub's runners draw the scene several times slower than a laptop, so allow plenty of time.
  timeout: 600_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 800 },
    launchOptions: {
      // Software rendering so WebGL works in headless environments.
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    cwd: appDir,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
