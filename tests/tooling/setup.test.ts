// scripts/setup.sh, locally and in the cloud, with stand-in tools: no network.
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A copy of the set-up script with stand-ins for node, npm, npx, gh and go, which log their calls. */
function run(nodeVersion: string, remote = '') {
  const dir = mkdtempSync(join(tmpdir(), 'setup-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'bin'));
  mkdirSync(join(dir, 'node_modules'));
  cpSync('scripts/setup.sh', join(dir, 'scripts/setup.sh'), { recursive: true });
  writeFileSync(join(dir, '.nvmrc'), '26.1.0\n');
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'package-lock.json'), '{}');
  for (const tool of ['node', 'npm', 'npx', 'gh', 'go']) {
    const body = tool === 'node' ? `echo ${nodeVersion}` : `echo "${tool} $*" >>"${dir}/calls"`;
    writeFileSync(join(dir, 'bin', tool), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, 'bin', tool), 0o755);
  }
  const setup = () =>
    spawnSync(join(dir, 'scripts/setup.sh'), {
      env: {
        ...process.env,
        CLAUDE_CODE_REMOTE: remote,
        XDG_DATA_HOME: dir, // no extension installed yet, whatever this machine has
        PATH: join(dir, 'bin') + delimiter + process.env.PATH,
      },
      encoding: 'utf8',
    });
  const calls = () => {
    try {
      return readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n');
    } catch {
      return [];
    }
  };
  return { setup, calls };
}

describe('scripts/setup.sh on a local machine', () => {
  it('stops on the wrong Node version, installing nothing', () => {
    const r = run('v22.0.0');
    const out = r.setup();
    expect(out.status).toBe(1);
    expect(out.stderr).toContain('need Node 26.1.0');
    expect(r.calls()).toEqual([]);
  });

  it('installs the packages, Chromium and the pinned gh stack, and skips npm ci next time', () => {
    const r = run('v26.1.0');
    expect(r.setup().status).toBe(0);
    expect(r.calls()).toEqual([
      'npm ci --no-audit --no-fund',
      'npx playwright install chromium',
      'gh extension list',
      expect.stringMatching(/^gh extension install github\/gh-stack --pin v\d/),
    ]);
    expect(r.setup().status).toBe(0);
    expect(r.calls().filter((c) => c.startsWith('npm ci'))).toHaveLength(1);
  });
});

it('scripts/setup.sh in the cloud installs the packages only: no Chromium, no gh stack', () => {
  const r = run('v26.1.0', 'true');
  expect(r.setup().status).toBe(0);
  expect(r.calls()).toEqual(['npm ci --no-audit --no-fund']);
});
