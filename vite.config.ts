import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Vite puts the built script in the head. Put it last in the body instead, so the loading screen
 * comes before the game's code and shows while that is still downloading.
 */
const scriptLast: Plugin = {
  name: 'script-last',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html) {
      const script = /[ \t]*<script type="module"[^>]*><\/script>\n?/.exec(html)?.[0];
      if (!script) throw new Error('script-last: no module script in the page');
      return html.replace(script, '').replace('</body>', () => `${script}</body>`);
    },
  },
};

export default defineConfig({
  plugins: [scriptLast, viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  test: {
    environment: 'node',
    testTimeout: 30_000,
    // Two suites, picked with `--project`: the game, and the scripts that build it. A test in
    // tests/tooling is tooling; any other is gameplay.
    projects: [
      {
        extends: true,
        test: {
          name: 'gameplay',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/tooling/**'],
        },
      },
      { extends: true, test: { name: 'tooling', include: ['tests/tooling/**/*.test.ts'] } },
    ],
  },
});
