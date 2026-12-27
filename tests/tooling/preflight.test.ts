// Dry runs of the /build pre-flight check (.claude/hooks/preflight.py) in a scratch git repo with
// a bare origin and a stand-in `gh`: no network (build-preflight AC-13).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ScratchRepo, type PrState } from './scratchRepo';

const SPEC = 'specs/process/demo.md';

const specText = (status: string, extra = '') => `---
id: demo
status: ${status}
---

# Demo

## Acceptance criteria

- [x] AC-1: Already built. (check: a test)
- [ ] AC-2: Still to build,
      over two lines. (check: another test)
- [ ] AC-3: Also to build.${extra}
`;

const repos: ScratchRepo[] = [];
afterEach(() => {
  for (const r of repos.splice(0)) r.remove();
});

/** A clone of a bare origin with a spec adopted on `adopt-demo` (or on main, `noBranch`). */
function makeRepo(pr: PrState | 'none', opts: { noBranch?: boolean } = {}): ScratchRepo {
  const repo = new ScratchRepo();
  repos.push(repo);
  if (pr !== 'none') repo.setPr('adopt-demo', pr);
  repo.write(SPEC, specText('draft'));
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', 'Draft demo');
  repo.git('push', '-q', 'origin', 'main');

  if (!opts.noBranch) repo.git('switch', '-q', '-c', 'adopt-demo');
  repo.write(SPEC, specText('adopted'));
  repo.git('commit', '-q', '-am', 'Adopt spec: demo');
  const sha = repo.git('rev-parse', 'HEAD');
  if (opts.noBranch) {
    repo.git('push', '-q', 'origin', 'main');
  } else {
    repo.git('push', '-q', 'origin', 'adopt-demo');
    if (pr === 'MERGED') repo.git('push', '-q', 'origin', 'adopt-demo:main');
    repo.git('switch', '-q', 'main');
    repo.git('branch', '-q', '-D', 'adopt-demo'); // a fresh clone has only main locally
  }
  repo.write(
    '.claude/state/pending-build',
    `${SPEC}\n${sha}\n${opts.noBranch ? '' : 'adopt-demo'}\n`,
  );
  repo.write('.claude/state/fresh-session', '');
  return repo;
}

const preflight = (repo: ScratchRepo, ...args: string[]) => repo.hook('preflight.py', args);

const markerPath = (repo: ScratchRepo) => join(repo.work, '.claude/state/pending-build');

/** Marker, branch, HEAD and working tree: what a stop must leave unchanged (AC-11). */
function snapshot(repo: ScratchRepo) {
  const m = markerPath(repo);
  return {
    marker: existsSync(m) ? readFileSync(m, 'utf8') : null,
    branch: repo.git('branch', '--show-current'),
    head: repo.git('rev-parse', 'HEAD'),
    tree: repo.git('status', '--porcelain'),
  };
}

/** A stop: one line on stderr, non-zero exit, nothing changed (build-preflight AC-11). */
function expectStop(repo: ScratchRepo, args: string[], reason: RegExp) {
  const before = snapshot(repo);
  const r = preflight(repo, ...args);
  expect(r.code).not.toBe(0);
  expect(r.out).toBe('');
  expect(r.err.trim().split('\n')).toHaveLength(1);
  expect(r.err).toMatch(reason);
  expect(snapshot(repo)).toEqual(before);
}

describe('build-preflight', () => {
  it('build-preflight AC-1: with the adoption PR open, builds on the up-to-date adoption branch', () => {
    const repo = makeRepo('OPEN');
    const r = preflight(repo);
    expect(r.code).toBe(0);
    expect(repo.git('branch', '--show-current')).toBe('adopt-demo');
    expect(repo.git('rev-parse', 'HEAD')).toBe(repo.git('rev-parse', 'origin/adopt-demo'));
    expect(existsSync(markerPath(repo))).toBe(false);
    const sha = repo.git('rev-parse', 'HEAD').slice(0, 7);
    const lines = r.out.trim().split('\n');
    expect(lines[0]).toBe(`Building demo (${SPEC}) from adopt commit ${sha}, on adopt-demo.`);
    expect(lines.slice(2)).toEqual([
      '- AC-2: Still to build, over two lines.',
      '- AC-3: Also to build.',
    ]);
  });

  it('build-preflight AC-2: with the adoption PR merged, the base is the up-to-date main', () => {
    const repo = makeRepo('MERGED');
    const r = preflight(repo);
    expect(r.code).toBe(0);
    expect(repo.git('branch', '--show-current')).toBe('main');
    expect(repo.git('rev-parse', 'HEAD')).toBe(repo.git('rev-parse', 'origin/main'));
    expect(r.out).toMatch(/, on main\.\n/);
  });

  it('build-preflight AC-2: with no adoption branch, the base is the up-to-date main', () => {
    const repo = makeRepo('none', { noBranch: true });
    repo.git('reset', '-q', '--hard', 'HEAD~1'); // local main behind origin
    const r = preflight(repo);
    expect(r.code).toBe(0);
    expect(repo.git('rev-parse', 'HEAD')).toBe(repo.git('rev-parse', 'origin/main'));
    expect(r.out).toMatch(/, on main\.\n/);
  });

  it('build-preflight AC-3, AC-11: with the adoption PR closed unmerged, it stops', () => {
    expectStop(makeRepo('CLOSED'), [], /closed without merging.*\/spec/);
  });

  it('build-preflight AC-4, AC-11: a spec changed since adoption stops and suggests /spec', () => {
    const repo = makeRepo('OPEN');
    repo.git('switch', '-q', 'adopt-demo');
    writeFileSync(join(repo.work, SPEC), specText('adopted', '\n- [ ] AC-4: Snuck in.'));
    repo.git('commit', '-q', '-am', 'Edit the spec');
    repo.git('push', '-q', 'origin', 'adopt-demo');
    repo.git('switch', '-q', 'main');
    expectStop(repo, [], /changed since it was adopted.*\/spec specs\/process\/demo\.md/);
  });

  it('build-preflight AC-5, AC-11: a spec whose status is not adopted stops', () => {
    const repo = makeRepo('none', { noBranch: true });
    // Adopted, then set back to draft in a later commit that names itself an adoption.
    writeFileSync(join(repo.work, SPEC), specText('draft'));
    repo.git('commit', '-q', '-am', 'Adopt spec: demo (status by hand)');
    repo.git('push', '-q', 'origin', 'main');
    writeFileSync(markerPath(repo), `${SPEC}\n${repo.git('rev-parse', 'HEAD')}\n\n`);
    expectStop(repo, [], /status draft, not adopted/);
  });

  it('build-preflight AC-6: given only a spec path, it finds the last Adopt spec: commit', () => {
    const repo = makeRepo('OPEN');
    rmSync(markerPath(repo));
    const adopt = repo.git('rev-parse', 'origin/adopt-demo').slice(0, 7);
    const r = preflight(repo, SPEC);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`from adopt commit ${adopt}, on adopt-demo.`);
  });

  it('build-preflight AC-6: a later commit that is not an adoption does not count', () => {
    const repo = makeRepo('none', { noBranch: true });
    rmSync(markerPath(repo));
    writeFileSync(join(repo.work, SPEC), specText('adopted', '\n- [ ] AC-4: Snuck in.'));
    repo.git('commit', '-q', '-am', 'Edit the spec');
    repo.git('push', '-q', 'origin', 'main');
    expectStop(repo, [SPEC], /changed since it was adopted/);
  });

  it('build-preflight AC-7, AC-11: with no argument and no marker, it asks which spec', () => {
    const repo = makeRepo('OPEN');
    rmSync(markerPath(repo));
    expectStop(repo, [], /Which spec\? Type \/build <spec path>/);
  });

  it('build-preflight AC-8, AC-11: a session that is not fresh stops, marker or not', () => {
    const repo = makeRepo('OPEN');
    rmSync(join(repo.work, '.claude/state/fresh-session'));
    expectStop(repo, [], /not fresh\. Type \/clear, then \/build/);
    rmSync(markerPath(repo));
    expectStop(repo, [SPEC], /not fresh\. Type \/clear, then \/build/);
  });

  it('build-preflight AC-10, AC-11: uncommitted changes stop it before switching branch', () => {
    const repo = makeRepo('OPEN');
    writeFileSync(join(repo.work, 'notes.txt'), 'work in progress\n');
    expectStop(repo, [], /uncommitted changes/);
  });

  it('process-improvements AC-3: given only a path, it builds on the newest adoption branch', () => {
    // The first adoption merged; the spec was then adopted again as adopt-demo-2, ... -10.
    const repo = makeRepo('MERGED');
    rmSync(markerPath(repo));
    repo.git('push', '-q', 'origin', 'origin/main:refs/heads/adopt-demo-2');
    repo.setPr('adopt-demo-2', 'MERGED');
    repo.git('switch', '-q', '--no-track', '-c', 'adopt-demo-10', 'origin/main');
    repo.write(SPEC, specText('adopted', '\n- [ ] AC-4: Added later.'));
    repo.git('commit', '-q', '-am', 'Adopt spec: demo');
    repo.git('push', '-q', 'origin', 'adopt-demo-10');
    repo.git('switch', '-q', 'main');
    repo.setPr('adopt-demo-10', 'OPEN');
    // Another spec whose id starts the same is not this one's.
    repo.git('push', '-q', 'origin', 'origin/main:refs/heads/adopt-demo-song');
    const r = preflight(repo, SPEC);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/, on adopt-demo-10\.\n/);
    expect(r.out).toContain('AC-4: Added later.');
  });

  it('process-improvements AC-3: with the newest adoption PR merged, it builds on main', () => {
    const repo = makeRepo('MERGED');
    rmSync(markerPath(repo));
    repo.git('push', '-q', 'origin', 'origin/main:refs/heads/adopt-demo-2');
    repo.setPr('adopt-demo-2', 'MERGED');
    const r = preflight(repo, SPEC);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/, on main\.\n/);
  });

  it('process-improvements AC-5: a spec with no readable criteria stops', () => {
    const repo = makeRepo('none', { noBranch: true });
    repo.write(SPEC, specText('adopted').replace(/- \[.\] (AC-\d+):/g, '- **$1:**'));
    repo.git('commit', '-q', '-am', 'Adopt spec: demo');
    repo.git('push', '-q', 'origin', 'main');
    rmSync(markerPath(repo));
    expectStop(repo, [SPEC], /no acceptance criteria that can be read.*- \[ \] AC-1:/);
  });

  it('build-preflight AC-11: a stop after switching branch switches back', () => {
    const repo = makeRepo('OPEN');
    // Local adoption branch has diverged from origin, so it cannot be fast-forwarded.
    repo.git('switch', '-q', '-c', 'adopt-demo', 'origin/adopt-demo~1');
    writeFileSync(join(repo.work, 'local.txt'), 'local\n');
    repo.git('add', 'local.txt');
    repo.git('commit', '-q', '-m', 'Local commit');
    repo.git('switch', '-q', 'main');
    expectStop(repo, [], /adopt-demo cannot be brought up to date/);
  });
});

describe("preflight.py and the spec's findings file", () => {
  const AUDIT = 'specs/audits/demo.md';
  const SRC = ['src/kept.ts', 'src/changed.ts', 'src/gone.ts'];

  const hashOf = (repo: ScratchRepo, path: string) => repo.git('hash-object', path).slice(0, 12);

  /** Commit on main and push. */
  function push(repo: ScratchRepo, message: string) {
    repo.git('add', '-A');
    repo.git('commit', '-q', '-m', message);
    repo.git('push', '-q', 'origin', 'main');
  }

  /**
   * Code on main, audited; then, if `moveOn`, main moves on; then the spec is adopted with the
   * findings, on an adoption branch from the audited commit.
   */
  function audited(moveOn?: (repo: ScratchRepo) => void, findings?: string): ScratchRepo {
    const repo = new ScratchRepo();
    repos.push(repo);
    for (const f of SRC) repo.write(f, `${f} as audited\n`);
    repo.write(SPEC, specText('draft'));
    push(repo, 'Code and draft');
    const map = SRC.map((f) => `- \`${f}\` \`${hashOf(repo, f)}\` what it does`).join('\n');

    repo.git('switch', '-q', '-c', 'adopt-demo');
    repo.write(SPEC, specText('adopted'));
    repo.write(AUDIT, findings ?? `# Audit findings: demo\n\n## Code map\n\n${map}\n`);
    repo.git('add', '-A');
    repo.git('commit', '-q', '-m', 'Adopt spec: demo');
    repo.git('push', '-q', 'origin', 'adopt-demo');
    repo.git('switch', '-q', 'main');
    moveOn?.(repo);
    repo.setPr('adopt-demo', 'OPEN');
    repo.write('.claude/state/fresh-session', '');
    return repo;
  }

  const lastLine = (repo: ScratchRepo) => {
    const r = preflight(repo, SPEC);
    expect(r.err).toBe('');
    expect(r.code).toBe(0);
    return r.out.trim().split('\n').at(-1);
  };

  const change = (repo: ScratchRepo) => {
    repo.write('src/changed.ts', 'changed\n');
    rmSync(join(repo.work, 'src/gone.ts'));
    push(repo, 'Move on');
  };

  it('audit-findings AC-5: prints the path, and that the code map still matches', () => {
    expect(lastLine(audited())).toBe(
      `Findings: ${AUDIT}. Every file in its code map still matches.`,
    );
  });

  it('audit-findings AC-5: lists code that reached main before the adoption merged', () => {
    const repo = audited(change);
    repo.git('switch', '-q', 'adopt-demo');
    repo.git('merge', '-q', '--no-edit', 'main');
    repo.git('push', '-q', 'origin', 'adopt-demo:main', 'adopt-demo');
    repo.git('switch', '-q', 'main');
    repo.setPr('adopt-demo', 'MERGED');
    expect(lastLine(repo)).toBe(
      `Findings: ${AUDIT}. No longer matching its code map: src/changed.ts, src/gone.ts.`,
    );
  });

  it('audit-findings AC-5: lists code a rebase brought in', () => {
    const repo = audited(change);
    repo.git('switch', '-q', 'adopt-demo');
    repo.git('rebase', '-q', 'main');
    repo.git('push', '-q', '--force', 'origin', 'adopt-demo');
    repo.git('switch', '-q', 'main');
    // Rebasing rewrote the adopt commit, so it is found again from the history.
    expect(lastLine(repo)).toBe(
      `Findings: ${AUDIT}. No longer matching its code map: src/changed.ts, src/gone.ts.`,
    );
  });

  const unrelated = (repo: ScratchRepo) => {
    repo.write('src/other.ts', 'not in the code map\n');
    push(repo, 'Move on elsewhere');
  };

  it('audit-findings AC-5: a rebase that leaves the mapped files alone lists none', () => {
    const repo = audited(unrelated);
    repo.git('switch', '-q', 'adopt-demo');
    repo.git('rebase', '-q', 'main');
    repo.git('push', '-q', '--force', 'origin', 'adopt-demo');
    repo.git('switch', '-q', 'main');
    expect(lastLine(repo)).toBe(`Findings: ${AUDIT}. Every file in its code map still matches.`);
  });

  it('audit-findings AC-5: a squash merge of the adoption lists none', () => {
    const repo = audited(unrelated);
    repo.git('merge', '-q', '--squash', 'adopt-demo');
    repo.git('commit', '-q', '-m', 'Adopt spec: demo (#1)');
    repo.git('push', '-q', 'origin', 'main');
    repo.setPr('adopt-demo', 'MERGED');
    expect(lastLine(repo)).toBe(`Findings: ${AUDIT}. Every file in its code map still matches.`);
  });

  it('audit-findings AC-5: reads an entry that runs on to a second line', () => {
    const repo = audited(undefined, '## Code map\n\n- `src/kept.ts`\n  `0000000000ab` runs on\n');
    expect(lastLine(repo)).toBe(
      `Findings: ${AUDIT}. No longer matching its code map: src/kept.ts.`,
    );
  });

  it('audit-findings AC-6: with no findings file it succeeds and says nothing of it', () => {
    const repo = makeRepo('OPEN');
    const r = preflight(repo);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('Findings');
  });

  it.each([
    ['empty', ''],
    ['without a code map', '# Audit findings: demo\n'],
    ['with a broken entry', '## Code map\n\n- `src/kept.ts` no fingerprint\n'],
    ['not text', null],
  ])('audit-findings AC-6: with a findings file %s it still succeeds', (_name, findings) => {
    const repo = audited(undefined, findings ?? undefined);
    if (findings === null) {
      repo.git('switch', '-q', 'adopt-demo');
      writeFileSync(join(repo.work, AUDIT), Buffer.from([0xff, 0xfe, 0x00]));
      repo.git('commit', '-q', '-am', 'Spoil the findings');
      repo.git('push', '-q', 'origin', 'adopt-demo');
      repo.git('switch', '-q', 'main');
    }
    expect(lastLine(repo)).toBe(
      `Findings: ${AUDIT} has no code map that can be read, so trust none of it unchecked.`,
    );
  });
});

describe('build-preflight freshness hook', () => {
  const hook = (repo: ScratchRepo, flag: string, payload?: object) =>
    repo.hook('preflight.py', [flag], { input: payload }).code;
  const fresh = (repo: ScratchRepo) => existsSync(join(repo.work, '.claude/state/fresh-session'));

  it('build-preflight AC-9: fresh from session start or /clear until a prompt that is not /build', () => {
    const repo = makeRepo('OPEN');
    rmSync(join(repo.work, '.claude/state'), { recursive: true });
    expect(hook(repo, '--session', { source: 'startup' })).toBe(0);
    expect(fresh(repo)).toBe(true);

    // /build, typed or expanded, keeps it fresh; so does /clear, which starts a new session.
    for (const p of [
      { prompt: '/build' },
      { prompt: '/build specs/process/demo.md' },
      { command_name: 'build' },
      { prompt: '/clear' },
    ]) {
      expect(hook(repo, '--prompt', p)).toBe(0);
      expect(fresh(repo)).toBe(true);
    }

    // Any other prompt, typed or a slash command, ends it.
    for (const p of [{ prompt: 'hello' }, { prompt: '/builder' }, { command_name: 'spec' }]) {
      hook(repo, '--session', { source: 'clear' });
      expect(hook(repo, '--prompt', p)).toBe(0);
      expect(fresh(repo)).toBe(false);
    }

    // Once ended, /build does not make it fresh again.
    expect(hook(repo, '--prompt', { prompt: '/build' })).toBe(0);
    expect(fresh(repo)).toBe(false);
  });
});
