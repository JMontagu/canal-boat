// Dry runs of .claude/hooks/big-read.py, which refuses a whole read of a large code file, so that
// an agent searches and reads the part it needs.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ScratchRepo } from './scratchRepo';

let repo: ScratchRepo;
beforeAll(() => {
  repo = new ScratchRepo();
  repo.write('src/big.ts', 'x\n'.repeat(401));
  repo.write('src/small.ts', 'x\n'.repeat(400));
  repo.write('specs/big.md', 'x\n'.repeat(900));
  repo.write('../outside.ts', 'x\n'.repeat(900));
});
afterAll(() => repo.remove());

function hook(input: object) {
  const r = repo.hook('big-read.py', [], { input });
  expect(r.code).toBe(0);
  expect(r.err).toBe('');
  return r.out ? JSON.parse(r.out).hookSpecificOutput : null;
}

const read = (file_path: string, range: object = {}) =>
  hook({ tool_name: 'Read', tool_input: { file_path, ...range } });

describe('big-read.py', () => {
  it('refuses a whole read of a large code file, and says what to do', () => {
    for (const path of ['src/big.ts', `${repo.work}/src/big.ts`]) {
      const out = read(path);
      expect(out.permissionDecision).toBe('deny');
      expect(out.permissionDecisionReason).toMatch(/src\/big\.ts has 401 lines.*Grep.*offset/);
    }
  });

  it.each([
    ['a range', 'src/big.ts', { offset: 10, limit: 50 }],
    ['a limit', 'src/big.ts', { limit: 50 }],
    ['a small file', 'src/small.ts', {}],
    ['a spec', 'specs/big.md', {}],
    ['a file outside the repo', '../outside.ts', {}],
    ['a missing file', 'src/none.ts', {}],
  ])('allows %s', (_name, path, range) => {
    expect(read(path, range)).toBeNull();
  });

  it('says nothing about other tools or odd input', () => {
    expect(hook({ tool_name: 'Edit', tool_input: { file_path: 'src/big.ts' } })).toBeNull();
    expect(hook({})).toBeNull();
  });
});
