// Scratch repos for the adopt.py tests, before and after a first adoption.
import { expect } from 'vitest';
import { ScratchRepo } from './scratchRepo';

export const SPEC = 'specs/systems/demo.md';
export const MARKER = '.claude/state/pending-build';

export const specText = (...acs: string[]) => `---
id: demo
status: draft
updated: 2026-01-01
---

# Demo

## Goal

A demo.

## Acceptance criteria

${acs.map((ac, i) => `- [ ] AC-${i + 1}: ${ac} (check: a test)`).join('\n')}
`;

const INDEX = '| Spec | Status |\n| --- | --- |\n| [demo](systems/demo.md) | draft |\n';

const repos: ScratchRepo[] = [];
/** Remove the repos made so far: for `afterEach`. */
export function removeRepos() {
  for (const r of repos.splice(0)) r.remove();
}

export function makeRepo(): ScratchRepo {
  const repo = new ScratchRepo();
  repos.push(repo);
  repo.write('specs/README.md', INDEX);
  repo.write('src/game.ts', 'game\n');
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', 'Start');
  repo.git('push', '-q', 'origin', 'main');
  return repo;
}

export const adopt = (repo: ScratchRepo, env?: NodeJS.ProcessEnv, spec = SPEC) =>
  repo.hook('adopt.py', [spec, 'Co-Authored-By: C <c@example.com>', 'Footer'], { env });

/** A repo with the demo spec adopted once. Its checkout is left on the adoption branch. */
export function adoptedRepo(): ScratchRepo {
  const repo = makeRepo();
  repo.write(SPEC, specText('One.', 'Two.'));
  const r = adopt(repo);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
  return repo;
}

export const mergeAdoption = (repo: ScratchRepo, branch: string) => {
  repo.git('push', '-q', 'origin', `${branch}:main`);
  repo.setPr(branch, 'MERGED');
};
