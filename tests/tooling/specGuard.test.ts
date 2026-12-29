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
      ['Agent', { subagent_type: 'auditor' }],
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
      bash('date +%F&.claude/x'),
      bash('ls specs & cat src/main.ts'),
      bash('ls specs\ncat src/main.ts'),
      bash('git status {specs,--x}'),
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

describe('spec-guard.py, in the auditor (audit-findings AC-3, AC-11 to AC-13)', () => {
  const sub = { agent_id: 'a1', agent_type: 'auditor' };

  it.each(
    label([
      ['Read', file('src/main.ts')],
      ['Grep', { path: 'src' }],
      ['Write', file('specs/audits/demo.md')],
      ['Edit', file('specs/audits/demo.md')],
      bash('git hash-object src/main.ts src/core/game.ts'),
      bash('git log -1 --format=%h --grep=^Adopt -- specs/audits/demo.md'),
      bash('git diff abc123 -- specs/a.md'),
      bash('git show abc123:specs/a.md'),
      bash('git rev-parse HEAD && date +%F'),
      bash('git ls-files src | wc -l'),
      bash('ls -la src/core'),
      bash('npx prettier --write specs/audits/demo.md'),
      // Searching and reading parts of files, so the auditor need not read them whole.
      bash("grep -rn 'update\\|focus' src/core"),
      bash('grep -nE "a|b>c;d" src/core/game.ts | head -40'),
      bash("sed -n '10,60p' src/core/game.ts"),
      bash("sed -n -e '/^export class/,/^}/p' -e '$p' src/core/game.ts"),
      bash('head -n 50 src/core/game.ts && tail -20 src/core/site.ts'),
      bash('cat src/core/revised.ts'),
      bash('rg -n "toPound\\(" src 2>/dev/null | sort | uniq -c'),
      bash('cd src/core && grep -c "$" game.ts 2>&1'),
      // Git history.
      bash("git log -S'holdingWalls' --format='%h %ad %s' --date=short -- src/core"),
      bash('git log -L 10,40:src/core/game.ts'),
      bash('git --no-pager log --numstat -5 # the last five'),
      bash('git blame -L 1,20 src/core/game.ts'),
      bash("git grep -n 'class Pound' HEAD~3 -- src"),
      bash('git show HEAD~1:src/core/game.ts | sed -n 1,80p'),
      bash('git cat-file -s HEAD:src/core/game.ts'),
      bash('git show HEAD@{1}:src/core/game.ts'),
      bash('git log --date=short --no-merges --author=x -p -U3 -- src'),
      bash('git grep -nwi -e pound -- src'),
      bash("find src tests -type f -name '*.ts' -not -path 'tests/tooling/*'"),
      bash('find src \\( -newer AGENTS.md -o -size +10k \\) -print | sort -rn | head'),
      bash("rg -n --glob '*.ts' -C3 Pound src"),
    ]),
  )('allows %s', (_name, call) => {
    expect(decide(call, sub)).toBe('allow');
  });

  it.each(
    label([
      ['Write', file('specs/a.md')],
      ['Write', file('src/a.ts')],
      ['Edit', file('specs/audits/../a.md')],
      ['Write', file('specs/audits-old/a.md')],
      ['Write', file('/tmp/elsewhere.md')],
      ['NotebookEdit', { notebook_path: 'src/a.ipynb' }],
      ['Agent', { subagent_type: 'Explore' }],
      bash('git commit -am x'),
      bash('git switch main'),
      bash('git -c core.pager=sh log'),
      bash('git grep -Osh x'),
      bash('git grep --open-files-in=sh x'),
      bash("sed -i 's/a/b/' src/main.ts"),
      bash("sed -n 'w src/a.ts' src/main.ts"),
      bash("sed -n '1e rm x' src/main.ts"),
      bash('sed s/a/b/ src/main.ts'),
      bash('rg --pre sh x src'),
      bash('sort -o src/a.ts src/main.ts'),
      bash('uniq src/main.ts src/a.ts'),
      bash('find src -delete'),
      bash('find src -exec rm {} ;'),
      bash('find src -execdir sh ;'),
      bash('find src -fprint src/a.ts'),
      bash('rg x {src,--pre=sh}'),
      bash('sort {-o,src/a.ts} src/main.ts'),
      bash('git log {--output=x,}'),
      bash('cat {a{b},--x}'),
      bash('cat ~/x'),
      bash('cat src/[ab].ts'),
      bash('git log --unknown-option'),
      bash('rg --unknown-option x'),
      bash('sort --compress-program=sh x'),
      bash('awk 1 src/main.ts'),
      bash('grep x src/main.ts > src/a.ts'),
      bash('grep x src/main.ts 2>/dev/null >src/a.ts'),
      bash('grep "$(rm -rf src)" src/main.ts'),
      bash('grep `rm src/main.ts` x'),
      bash('cat $HOME/x'),
      bash("ls # '\nrm src/main.ts '"),
      bash("grep 'unclosed src"),
      bash('(rm src/main.ts)'),
      bash('git hash-object -w src/main.ts'),
      bash('git diff --output=src/a.ts'),
      bash('git log -p --outp=src/a.ts'),
      bash('git show --ext-diff HEAD'),
      bash('git status > specs/audits/demo.md'),
      bash('git status\nrm src/main.ts'),
      bash('ls & rm src/main.ts'),
      bash('rm specs/audits/demo.md'),
      bash('npx prettier --write src/main.ts'),
      bash('npx prettier --write specs/audits/../a.md'),
    ]),
  )('denies %s', (_name, call) => {
    expect(decide(call, sub)).toBe('deny');
  });

  it('audit-findings AC-12: says what is allowed when it refuses', () => {
    const input = { session_id: 's1', tool_name: 'Bash', tool_input: { command: 'awk 1 x' } };
    const r = repo.hook('spec-guard.py', ['tool'], { input: { ...input, ...sub } });
    const reason = JSON.parse(r.out).hookSpecificOutput.permissionDecisionReason;
    expect(reason).toMatch(/awk 1 x.*Allowed: .*find.*git .*grep.*sed -n/s);
  });

  it('gives no other sub-agent the right to write its findings', () => {
    for (const agent_type of ['Explore', 'general-purpose']) {
      const other = { agent_id: 'a2', agent_type };
      expect(decide(['Write', file('specs/audits/demo.md')], other)).toBe('deny');
      expect(decide(['Edit', file('specs/audits/demo.md')], other)).toBe('deny');
    }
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
