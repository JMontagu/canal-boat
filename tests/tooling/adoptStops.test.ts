// Dry runs of .claude/hooks/adopt.py where it stops before its commit: the owner's checkout must be
// left exactly as it was (process-improvements AC-4, AC-5).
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

/** Everything a stop must leave as it was. */
const snapshot = (repo: ScratchRepo) => ({
  branch: repo.git('branch', '--show-current'),
  branches: repo.git('for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads'),
  remote: repo.git('ls-remote', '--heads', 'origin'),
  status: repo.git('status', '--porcelain', '--untracked-files=all'),
  staged: repo.git('diff', '--cached'),
  unstaged: repo.git('diff'),
  spec: repo.read(SPEC),
  stash: repo.git('stash', 'list'),
  marker: repo.read(MARKER),
});

function expectStop(repo: ScratchRepo, reason: RegExp) {
  const before = snapshot(repo);
  const r = adopt(repo);
  expect(r.code).not.toBe(0);
  expect(r.err).toMatch(reason);
  expect(snapshot(repo)).toEqual(before);
}

describe('process-improvements AC-4: a stop before the commit leaves everything as it was', () => {
  it('when files outside specs/ have changed', () => {
    const repo = makeRepo();
    repo.write(SPEC, specText('One.'));
    repo.write('src/game.ts', 'mine\n');
    expectStop(repo, /files outside specs\/ have changed[^]*src\/game\.ts/);
  });

  it('when the spec has no changes', () => {
    expectStop(adoptedRepo(), /has no changes to adopt/);
  });

  it('when the spec has no front matter, or no id', () => {
    const repo = makeRepo();
    repo.write(SPEC, specText('One.').replace(/^---\n/, ''));
    expectStop(repo, /has no front matter/);
    repo.write(SPEC, specText('One.').replace('id: demo\n', ''));
    expectStop(repo, /has no id/);
  });

  it('process-improvements AC-5: when no criteria can be read, and it shows the form', () => {
    const repo = makeRepo();
    repo.write(SPEC, specText('One.').replace('- [ ] AC-1:', '- **AC-1:**'));
    expectStop(repo, /no acceptance criteria that can be read[^]*- \[ \] AC-1: </);
  });

  it('when an earlier adoption branch has no PR', () => {
    const repo = makeRepo();
    repo.git('push', '-q', 'origin', 'main:refs/heads/adopt-demo');
    repo.write(SPEC, specText('One.'));
    expectStop(repo, /cannot read the PR for adopt-demo/);
  });

  it('when the edits clash with the open adoption, staged or not', () => {
    const repo = adoptedRepo();
    repo.git('switch', '-q', 'main');
    repo.git('branch', '-q', '-D', 'adopt-demo'); // the script makes it again, then removes it
    repo.write(SPEC, specText('Something else.'));
    expectStop(repo, /clash with origin\/adopt-demo.*make them on adopt-demo/);
    repo.git('add', SPEC);
    expectStop(repo, /clash with origin\/adopt-demo/);
  });

  it('when the edits clash with main', () => {
    const repo = adoptedRepo();
    mergeAdoption(repo, 'adopt-demo');
    repo.git('switch', '-q', '--detach', 'adopt-demo');
    repo.write(SPEC, specText('One, by someone else.', 'Two.'));
    repo.git('commit', '-q', '-am', 'Edit on main');
    repo.git('push', '-q', 'origin', 'HEAD:main');
    repo.git('switch', '-q', 'adopt-demo');
    repo.write(SPEC, specText('One, by the owner.', 'Two.'));
    expectStop(repo, /clash with origin\/main/);
  });

  it('when the local adoption branch has diverged', () => {
    const repo = adoptedRepo();
    repo.git('commit', '-q', '--amend', '-m', 'Adopt spec: demo (reworded)');
    repo.write(SPEC, specText('One.', 'Two.', 'Three.'));
    expectStop(repo, /adopt-demo has diverged/);
  });

  it('when the commit itself is refused', () => {
    const repo = adoptedRepo();
    mergeAdoption(repo, 'adopt-demo');
    repo.write(SPEC, specText('One.', 'Two.', 'Three.'));
    repo.write('specs/systems/notes.md', 'an untracked file\n');
    repo.git('config', 'core.hooksPath', '../hooks');
    repo.write('../hooks/pre-commit', '#!/bin/sh\nexit 1\n');
    repo.git('config', 'alias.x', '!chmod +x ../hooks/pre-commit');
    repo.git('x');
    expectStop(repo, /git commit [^]*failed/);
    expect(repo.read('specs/systems/notes.md')).toBe('an untracked file\n');
  });
});
