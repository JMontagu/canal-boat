// Dry runs of .claude/hooks/spec-guard.py, which keeps a /spec session to the specs
// (process-improvements AC-6).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ScratchRepo } from './scratchRepo';

type Call = [tool: string, input: Record<string, unknown>];

let repo: ScratchRepo;
beforeAll(() => {
  repo = new ScratchRepo();
  repo.hook('spec-guard.py', ['expand'], { input: { command_name: 'spec', session_id: 's1' } });
});
afterAll(() => repo.remove());

/** What the guard decides: 'allow' when it has nothing to say. */
function decide([tool_name, tool_input]: Call, extra: object = {}): string {
  const input = { session_id: 's1', tool_name, tool_input, ...extra };
  const r = repo.hook('spec-guard.py', ['tool'], { input });
  expect(r.err).toBe('');
  return r.out ? JSON.parse(r.out).hookSpecificOutput.permissionDecision : 'allow';
}

const file = (path: string) => ({ file_path: path });
const bash = (command: string): Call => ['Bash', { command }];
const label = (calls: Call[]) =>
  calls.map((c) => [`${c[0]} ${Object.values(c[1])[0]}`, c] as const);
const ADOPT = '.claude/hooks/adopt.py specs/a.md "Co-Authored-By: C <c@example.com>" "Footer"';

describe('spec-guard.py, in the /spec session', () => {
  it.each(
    label([
      ['Read', file('specs/systems/survey.md')],
      ['Read', file('docs/look-book/README.md')],
      ['Read', file('AGENTS.md')],
      ['Read', file('/tmp/elsewhere.txt')],
      ['Grep', { path: 'specs', pattern: 'x' }],
      ['Edit', file('specs/systems/survey.md')],
      ['Write', file('specs/systems/new.md')],
      ['Agent', { subagent_type: 'Explore' }],
      bash('git status --short'),
      bash('git diff -- specs/README.md'),
      bash('npx prettier --write specs/a.md && ls specs'),
    ]),
  )('allows %s', (_name, call) => {
    expect(decide(call)).toBe('allow');
  });

  it.each(
    label([
      ['Read', file('src/main.ts')],
      ['Read', file('plans/survey.md')],
      ['Read', file('specs/../src/main.ts')],
      ['Grep', { path: 'src', pattern: 'x' }],
      ['Grep', { pattern: 'x' }],
      ['Edit', file('src/main.ts')],
      ['Write', file('docs/look-book/new.md')],
      ['Write', file('AGENTS.md')],
      ['Agent', { subagent_type: 'general-purpose' }],
      bash('cat src/main.ts'),
      bash('git status; cat src/main.ts'),
      bash('git diff -- src'),
      bash('git status > specs/a.md'),
      bash('ls $(cat specs/a.md)'),
      bash('git commit -am x'),
      bash(`${ADOPT}; git push`),
    ]),
  )('denies %s', (_name, call) => {
    expect(decide(call)).toBe('deny');
  });

  it('asks the owner before adopting', () => {
    expect(decide(bash(ADOPT))).toBe('ask');
  });
});

describe("spec-guard.py, in the audit's sub-agent", () => {
  const sub = { agent_id: 'a1' };

  it.each(
    label([['Read', file('src/main.ts')], ['Grep', { path: 'src' }], bash('cat src/main.ts')]),
  )('allows %s', (_name, call) => {
    expect(decide(call, sub)).toBe('allow');
  });

  it.each(
    label([
      ['Edit', file('specs/a.md')],
      ['Write', file('src/a.ts')],
      ['Agent', { subagent_type: 'Explore' }],
      bash('git switch main'),
      bash('rm specs/a.md'),
      bash('echo x > src/a.ts'),
      bash('cat .claude/state/spec-session'),
    ]),
  )('denies %s', (_name, call) => {
    expect(decide(call, sub)).toBe('deny');
  });
});

it('spec-guard.py leaves every other session alone, and any session once it is off', () => {
  const call: Call = ['Edit', file('src/main.ts')];
  expect(decide(call, { session_id: 's2' })).toBe('allow');
  const other = new ScratchRepo();
  try {
    // Another command does not turn it on.
    other.hook('spec-guard.py', ['expand'], { input: { command_name: 'build', session_id: 's1' } });
    const input = { session_id: 's1', tool_name: call[0], tool_input: call[1] };
    expect(other.hook('spec-guard.py', ['tool'], { input }).out).toBe('');
  } finally {
    other.remove();
  }
});
