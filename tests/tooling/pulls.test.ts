// Dry runs of .claude/hooks/pulls.py, which opens and stacks pull requests over GitHub's REST API,
// in a scratch git repo with a stand-in `gh`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ScratchRepo } from './scratchRepo';

let repo: ScratchRepo;
beforeEach(() => {
  repo = new ScratchRepo();
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', 'Start');
  repo.git('push', '-q', 'origin', 'main');
});
afterEach(() => repo.remove());

/** A new branch on the current one, with one commit. */
function layer(branch: string, subject: string) {
  repo.git('switch', '-q', '-c', branch);
  repo.write(`${branch}.txt`, subject);
  repo.git('add', '-A');
  repo.git('commit', '-q', '-m', subject);
}

const pulls = (...args: string[]) => repo.hook('pulls.py', args);

function submit(...branches: string[]) {
  const r = pulls('submit', ...branches);
  expect(r.err).toBe('');
  expect(r.code).toBe(0);
  return r.out;
}

const prs = () => repo.github().prs.map((p) => [p.head, p.base, p.title, p.stack]);

describe('pulls.py submit', () => {
  it('pushes one branch and opens its PR on main, with no stack', () => {
    layer('one', 'First layer');
    expect(submit('one')).toBe('#1 open one -> main https://example.invalid/one\n');
    expect(repo.git('rev-parse', 'origin/one')).toBe(repo.git('rev-parse', 'one'));
    expect(prs()).toEqual([['one', 'main', 'First layer', null]]);
  });

  it('stacks each branch on the one below, then adds a later layer to the same stack', () => {
    layer('one', 'First layer');
    layer('two', 'Second layer');
    submit('one', 'two');
    layer('three', 'Third layer');
    const out = submit('one', 'two', 'three');
    expect(prs()).toEqual([
      ['one', 'main', 'First layer', 1],
      ['two', 'one', 'Second layer', 1],
      ['three', 'two', 'Third layer', 1],
    ]);
    expect(out).toContain('#3 open three -> two');
    expect(submit('one', 'two', 'three')).toBe(out);
    expect(repo.github().stacks).toBe(1);
  });

  it('pushes the branches above a changed one after they are rebased', () => {
    layer('one', 'First layer');
    layer('two', 'Second layer');
    submit('one', 'two');
    repo.git('switch', '-q', 'one');
    repo.write('fix.txt', 'fix\n');
    repo.git('add', '-A');
    repo.git('commit', '-q', '-m', 'Review fix');
    repo.git('switch', '-q', 'two');
    repo.git('rebase', '-q', '--update-refs', 'one');
    submit('one', 'two');
    for (const b of ['one', 'two']) {
      expect(repo.git('rev-parse', `origin/${b}`)).toBe(repo.git('rev-parse', b));
    }
  });

  it('keeps the base of a bottom PR, and points a wrong one at the branch below', () => {
    layer('one', 'First layer');
    layer('two', 'Second layer');
    repo.setPr('two', 'OPEN');
    submit('one', 'two');
    expect(repo.pr('two')?.base).toBe('one');
  });

  it('stops at a branch whose PR has merged', () => {
    layer('one', 'First layer');
    repo.setPr('one', 'MERGED');
    const r = pulls('submit', 'one');
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/one has already merged/);
    expect(repo.git('ls-remote', '--heads', 'origin', 'one')).toBe('');
  });

  it('opens a new PR from a branch name used again after its PR merged', () => {
    layer('one', 'First layer');
    submit('one');
    repo.setPr('one', 'MERGED');
    repo.git('push', '-q', 'origin', 'one:main');
    repo.write('more.txt', 'more\n');
    repo.git('add', '-A');
    repo.git('commit', '-q', '-m', 'Follow-up');
    expect(submit('one')).toBe('#2 open one -> main https://example.invalid/one\n');
    expect(repo.pr('one')?.title).toBe('Follow-up');
  });

  it('says what GitHub refused', () => {
    layer('one', 'First layer');
    const r = repo.hook('pulls.py', ['submit', 'one'], { env: { FAKE_FAIL: 'POST pulls' } });
    expect(r.code).not.toBe(0);
    expect(r.err).toMatch(/stand-in failure/);
  });
});

it('pulls.py writes a description and a comment, and shows a stack', () => {
  layer('one', 'First layer');
  layer('two', 'Second layer');
  submit('one', 'two');
  repo.write('../body.md', 'What it does.\n');
  expect(pulls('body', '2', '../body.md').err).toBe('');
  expect(pulls('comment', 'one', '../body.md').err).toBe('');
  expect(repo.pr('two')?.body).toBe('What it does.\n');
  expect(repo.github().comments).toEqual([[1, 'What it does.\n']]);
  expect(pulls('view', 'two').out.split('\n').slice(0, 2)).toEqual([
    '#1 open one -> main https://example.invalid/one',
    '#2 open two -> one https://example.invalid/two',
  ]);
});
