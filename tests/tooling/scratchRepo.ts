// A scratch git repo with a bare origin, and stand-ins for `gh` and `npx`, for dry runs of the
// scripts in .claude/hooks: no network (build-preflight AC-13, process-improvements AC-7).
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export type PrState = 'OPEN' | 'MERGED' | 'CLOSED';

// PR states are files, <dir>/prs/<branch>; a branch without one has no PR. FAKE_FAIL names a call
// to fail, such as "stack submit".
const GH = `#!/bin/sh
prs="$(dirname "$0")/../prs"
[ -n "$FAKE_FAIL" ] && case "$*" in "$FAKE_FAIL"*) echo "stand-in failure" >&2; exit 1;; esac
case "$1 $2" in
"stack init") ;;
"stack submit") b=$(git branch --show-current); git push -q origin "$b" && echo OPEN >"$prs/$b";;
"pr view")
  [ -f "$prs/$3" ] || { echo "no pull requests found" >&2; exit 1; }
  case "$*" in *"--json url"*) echo "https://example.invalid/$3";; *) cat "$prs/$3";; esac;;
"pr edit") cp "$5" "$prs/$3.body";;
"pr list") [ ! -f "$prs/$4.above" ] || cat "$prs/$4.above";;
*) echo "unexpected: gh $*" >&2; exit 1;;
esac
`;

export class ScratchRepo {
  readonly dir = mkdtempSync(join(tmpdir(), 'hooks-'));
  readonly work = join(this.dir, 'work');
  readonly env: NodeJS.ProcessEnv;

  constructor() {
    const bin = join(this.dir, 'bin');
    mkdirSync(bin);
    mkdirSync(join(this.dir, 'prs'));
    writeFileSync(join(this.dir, 'gitconfig'), '');
    for (const [name, script] of [
      ['gh', GH],
      ['npx', '#!/bin/sh\nexit 0\n'],
    ] as const) {
      writeFileSync(join(bin, name), script);
      chmodSync(join(bin, name), 0o755);
    }
    this.env = {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      GIT_CONFIG_GLOBAL: join(this.dir, 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
      CLAUDE_PROJECT_DIR: this.work,
    };
    const run = (...args: string[]) =>
      execFileSync('git', args, { cwd: this.dir, env: this.env, stdio: 'pipe' });
    run('init', '-q', '--bare', '-b', 'main', 'origin.git');
    run('clone', '-q', 'origin.git', 'work');
    this.write('.gitignore', '.claude/state/\n');
  }

  git(...args: string[]): string {
    const out = execFileSync('git', args, {
      cwd: this.work,
      env: this.env,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return out.trimEnd();
  }

  write(path: string, text: string) {
    mkdirSync(dirname(join(this.work, path)), { recursive: true });
    writeFileSync(join(this.work, path), text);
  }

  /** A file's text, or null if it isn't there. */
  read(path: string): string | null {
    const p = join(this.work, path);
    return existsSync(p) ? readFileSync(p, 'utf8') : null;
  }

  setPr(branch: string, state: PrState) {
    writeFileSync(join(this.dir, 'prs', branch), `${state}\n`);
  }

  /** Run one of the real hooks in this repo. */
  hook(name: string, args: string[], opts: { input?: object; env?: NodeJS.ProcessEnv } = {}) {
    const r = spawnSync('python3', [resolve(__dirname, '../../.claude/hooks', name), ...args], {
      cwd: this.work,
      env: { ...this.env, ...opts.env },
      input: JSON.stringify(opts.input ?? {}),
      encoding: 'utf8',
    });
    return { code: r.status, out: r.stdout, err: r.stderr };
  }

  remove() {
    rmSync(this.dir, { recursive: true, force: true });
  }
}
