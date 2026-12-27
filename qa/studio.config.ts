import { defineConfig } from '@playwright/test';
import path from 'node:path';

// Saves the look-dev studio's contact sheets as images: `npm run studio:sheet`.
//   STUDIO       subject ids to save, comma-separated (default: every subject)
//   STUDIO_OUT   where the images go (default: studio-out)
//   STUDIO_PORT  dev server port (default 5175)
const port = Number(process.env.STUDIO_PORT ?? 5175);

export default defineConfig({
  testDir: '.',
  testMatch: 'studio.spec.ts',
  timeout: 300_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    launchOptions: {
      // A cloud container's own Chromium (.claude/hooks/session-start.sh); unset elsewhere.
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
      // Software rendering, as in the QA playthrough, so it runs headless anywhere.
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
    cwd: path.resolve('.'),
    url: `http://localhost:${port}/studio.html`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
