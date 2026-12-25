import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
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
