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

const GH = readFileSync(join(__dirname, 'fakeGh.py'), 'utf8');

/** A pull request as the stand-in `gh` holds it. */
export interface Pr {
  number: number;
  head: string;
  base: string;
  title: string;
  body: string;
  state: PrState;
  stack: number | null;
  /** The head's commit when the PR was last set to a state. */
  sha?: string;
}

interface Db {
  prs: Pr[];
  stacks: number;
  comments: [number, string][];
}

export class ScratchRepo {
  readonly dir = mkdtempSync(join(tmpdir(), 'hooks-'));
  readonly work = join(this.dir, 'work');
  readonly env: NodeJS.ProcessEnv;

  constructor() {
    const bin = join(this.dir, 'bin');
    mkdirSync(bin);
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

  /** What the stand-in GitHub holds. */
  github(): Db {
    const p = join(this.dir, 'gh.json');
    return existsSync(p)
      ? (JSON.parse(readFileSync(p, 'utf8')) as Db)
      : { prs: [], stacks: 0, comments: [] };
  }

  /** The newest PR from a branch. */
  pr(branch: string): Pr | undefined {
    return this.github()
      .prs.filter((p) => p.head === branch)
      .at(-1);
  }

  /** Set the state of the branch's PR, opening one on main if it has none. */
  setPr(branch: string, state: PrState, base = 'main') {
    const db = this.github();
    const pr = db.prs.filter((p) => p.head === branch).at(-1);
    if (pr) pr.state = state;
    else {
      const number = db.prs.length + 1;
      db.prs.push({ number, head: branch, base, title: branch, body: '', state, stack: null });
    }
    const set = db.prs.filter((p) => p.head === branch).at(-1)!;
    if (this.git('branch', '--list', branch)) set.sha = this.git('rev-parse', branch);
    writeFileSync(join(this.dir, 'gh.json'), JSON.stringify(db));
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
