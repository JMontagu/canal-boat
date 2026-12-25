// Dry runs of .claude/hooks/adopt.py, the last step of /spec, in a scratch git repo with a
// stand-in `gh`: adopting a spec, and adopting it again (process-improvements AC-1, AC-2).
import { afterEach, describe, expect, it } from 'vitest';
import {
  MARKER,
  SPEC,
  adopt,
  adoptedRepo,
  makeRepo,
  mergeAdoption,
  removeRepos,
  specText,
} from './adoptRepo';
import type { ScratchRepo } from './scratchRepo';

afterEach(removeRepos);

describe('adopt.py', () => {
  it('adopts a new spec on its own branch, with its PR and the hand-off marker', () => {
    const repo = makeRepo();
    const main = repo.git('rev-parse', 'main');
    repo.write(SPEC, specText('One.', 'Two.'));
    repo.write('.claude/state/spec-session', 's1\n');
    const r = adopt(repo);
    expect(r.code).toBe(0);
    const sha = repo.git('rev-parse', 'HEAD');
    expect(r.out.trim()).toBe(
      `Adopted demo (${sha.slice(0, 7)}) in https://example.invalid/adopt-demo.`,
    );
    expect(repo.git('branch', '--show-current')).toBe('adopt-demo');
    expect(repo.git('rev-parse', 'origin/adopt-demo')).toBe(sha);
    expect(repo.git('rev-parse', 'main')).toBe(main);
    expect(repo.git('log', '-1', '--format=%B')).toBe(
      'Adopt spec: demo\n\nA demo.\n\n- AC-1: One.\n- AC-2: Two.\n\nCo-Authored-By: C <c@example.com>',
    );
    expect(repo.read(SPEC)).toContain('status: adopted');
    expect(repo.read('specs/README.md')).toContain('| [demo](systems/demo.md) | adopted |');
    expect(repo.read(MARKER)).toBe(`${SPEC}\n${sha}\nadopt-demo\n`);
    expect(repo.read('.claude/state/spec-session')).toBeNull();
    expect(repo.git('status', '--porcelain') + repo.git('stash', 'list')).toBe('');
  });

  it.each(['adopt-demo', 'main', 'later-stage'])(
    'process-improvements AC-1: with the PR open, new text joins it (edited on %s)',
    (from) => {
      const repo = adoptedRepo();
      const first = repo.git('rev-parse', 'HEAD');
      if (from === 'later-stage') {
        repo.git('switch', '-q', '-c', from);
        repo.write('src/game.ts', 'built\n');
        repo.git('commit', '-q', '-am', 'Build');
      } else if (from === 'main') {
        // The owner has the adoption on their local main; origin's is still without it.
        repo.git('switch', '-q', 'main');
        repo.git('merge', '-q', '--ff-only', 'adopt-demo');
      }
      repo.write(SPEC, specText('One.', 'Two, changed.', 'Three.'));
      writeAbove(repo, 'adopt-demo', '7');
      const r = adopt(repo);
      expect(r.err).toBe('');
      expect(r.code).toBe(0);
      expect(r.out).toMatch(/Stacked on it: #7\. Run gh stack sync/);
      expect(repo.git('branch', '--show-current')).toBe('adopt-demo');
      expect(repo.git('rev-parse', 'HEAD~1')).toBe(first);
      expect(repo.git('rev-parse', 'origin/adopt-demo')).toBe(repo.git('rev-parse', 'HEAD'));
      expect(repo.git('diff', '--name-only', 'HEAD~1')).toBe(SPEC);
      // The commit names what changed since last time; the PR, all that it adopts.
      expect(repo.git('log', '-1', '--format=%B')).toContain(
        '\n\n- AC-2: Two, changed.\n- AC-3: Three.\n\n',
      );
      expect(prBody(repo, 'adopt-demo')).toContain(
        '- AC-1: One.\n- AC-2: Two, changed.\n- AC-3: Three.\n',
      );
      // And /build takes it, from the marker or from the path alone.
      for (const args of [[], [SPEC]]) {
        repo.write('.claude/state/fresh-session', '');
        const built = repo.hook('preflight.py', args);
        expect(built.err).toBe('');
        expect(built.out).toMatch(/on adopt-demo\.\n[^]*AC-3: Three\./);
      }
    },
  );

  it('process-improvements AC-2: once merged, adopting again makes a numbered branch', () => {
    const repo = adoptedRepo();
    for (const [n, text] of [
      [2, 'Three.'],
      [3, 'Four.'],
    ] as const) {
      const last = n === 2 ? 'adopt-demo' : 'adopt-demo-2';
      const old = repo.git('rev-parse', last);
      mergeAdoption(repo, last);
      repo.write(SPEC, specText('One.', 'Two.', text));
      const r = adopt(repo);
      expect(r.err).toBe('');
      expect(repo.git('branch', '--show-current')).toBe(`adopt-demo-${n}`);
      expect(repo.git('rev-parse', 'HEAD~1')).toBe(repo.git('rev-parse', 'origin/main'));
      expect(repo.git('rev-parse', last, `origin/${last}`)).toBe(`${old}\n${old}`);
      expect(prBody(repo, `adopt-demo-${n}`)).toContain(`changes:\n\n- AC-3: ${text}\n\n`);
      expect(repo.read(MARKER)).toContain(`\nadopt-demo-${n}\n`);
    }
  });

  it.each(['the closed branch', 'main'])(
    'process-improvements AC-2: once closed unmerged, it starts again from main (edited on %s)',
    (from) => {
      const repo = adoptedRepo();
      const old = repo.git('rev-parse', 'HEAD');
      repo.setPr('adopt-demo', 'CLOSED');
      if (from === 'main') repo.git('switch', '-q', 'main');
      repo.write(SPEC, specText('One.', 'Two.', 'Three.'));
      const r = adopt(repo);
      expect(r.err).toBe('');
      expect(repo.git('branch', '--show-current')).toBe('adopt-demo-2');
      expect(repo.git('rev-parse', 'HEAD~1')).toBe(repo.git('rev-parse', 'origin/main'));
      expect(repo.git('rev-parse', 'origin/adopt-demo')).toBe(old);
      expect(repo.git('log', '-1', '--format=%B')).toContain(
        '- AC-1: One.\n- AC-2: Two.\n- AC-3: Three.\n',
      );
      expect(repo.read(SPEC)).toContain('AC-3: Three.');
      expect(repo.git('status', '--porcelain') + repo.git('stash', 'list')).toBe('');
    },
  );
});

it('adopt.py: a failure after the commit says where the commit is', () => {
  const repo = makeRepo();
  const main = repo.git('rev-parse', 'main');
  repo.write(SPEC, specText('One.'));
  const r = adopt(repo, { FAKE_FAIL: 'stack submit' });
  expect(r.code).not.toBe(0);
  expect(r.err).toMatch(/The commit \w{7} is on adopt-demo; main is untouched/);
  expect(repo.git('log', '-1', '--format=%s', 'adopt-demo')).toBe('Adopt spec: demo');
  expect(repo.git('rev-parse', 'main')).toBe(main);
  expect(repo.read(MARKER)).toBeNull();
});

/** Give the stand-in `gh` open PRs stacked on a branch. */
function writeAbove(repo: ScratchRepo, branch: string, numbers: string) {
  repo.write(`../prs/${branch}.above`, `${numbers}\n`);
}

/** The description the script gave a PR. */
function prBody(repo: ScratchRepo, branch: string): string {
  return repo.read(`../prs/${branch}.body`) ?? '';
}
