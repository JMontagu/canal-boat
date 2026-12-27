import { defineConfig } from '@playwright/test';
import path from 'node:path';

// The QA playthrough. Environment:
//   QA_APP_DIR  checkout of the game to play (default: this repo). CI points it at the base branch
//               to record a baseline run with the same script.
//   QA_OUT      where run.json and screenshots go (default: qa-out/head)
//   QA_STRICT   0 to only record failed checks and errors, instead of failing on them
//   QA_PORT     dev server port (default 5174, so it never reuses a `npm run dev` on 5173)
//
// Vite refuses a second dev server for the same project; `--bypass-lock` lets the playthrough run
// its own server on its own port while a `npm run dev` is open.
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
      // A cloud container's own Chromium (.claude/hooks/session-start.sh); unset elsewhere.
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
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
    command: `npx vite --port ${port} --strictPort --bypass-lock`,
    cwd: appDir,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
