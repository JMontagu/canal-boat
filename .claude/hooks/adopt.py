#!/usr/bin/env python3
"""Adopt a spec: the last step of /spec, run as one script so it is the same every time.

    .claude/hooks/adopt.py <spec path> "<Co-Authored-By line>"

1. Every changed file must be under specs/; otherwise stop, touching nothing.
2. Get onto an up-to-date main, carrying the spec edits over from any other branch.
3. Set the spec's status to adopted and its updated date, and its row in the specs/README.md Index.
4. Prettier, then commit only those files to main, as "Adopt spec: <id>", with the goal and the
   new or changed ACs in the body. Push. No branch, no PR.
5. Write the hand-off marker for /build (spec path, adopt SHA), and turn off the /spec guard.

spec-guard.sh makes Claude Code ask the owner before this runs.
"""

import datetime
import os
import re
import subprocess
import sys

ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
STATE = os.path.join(ROOT, '.claude', 'state')


def git(*args, check=True):
    r = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True)
    if check and r.returncode != 0:
        fail(f'git {" ".join(args)} failed:\n{r.stderr.strip()}')
    return r.stdout


def fail(msg):
    print(f'Not adopted: {msg}', file=sys.stderr)
    sys.exit(1)


def changed_files():
    out = git('status', '--porcelain', '--untracked-files=all')
    return [line[3:].split(' -> ')[-1] for line in out.splitlines() if line.strip()]


def main():
    if len(sys.argv) != 3:
        fail('usage: adopt.py <spec path> "<Co-Authored-By line>"')
    spec, coauthor = sys.argv[1], sys.argv[2].strip()
    spec = os.path.relpath(os.path.join(ROOT, spec), ROOT)
    if not spec.startswith('specs/') or not spec.endswith('.md'):
        fail(f'{spec} is not a spec under specs/.')
    if not coauthor.startswith('Co-Authored-By:'):
        fail('the second argument must be the Co-Authored-By line.')

    files = changed_files()
    others = [f for f in files if not f.startswith('specs/')]
    if others:
        fail('files outside specs/ have changed; they are the owner\'s work:\n  ' + '\n  '.join(others))
    if spec not in files:
        fail(f'{spec} has no changes to adopt.')

    # 2. Onto an up-to-date main.
    if git('branch', '--show-current').strip() != 'main':
        git('stash', 'push', '--include-untracked', '--', *files)
        git('switch', 'main')
        git('pull', '--ff-only')
        if subprocess.run(['git', 'stash', 'pop'], cwd=ROOT, capture_output=True).returncode != 0:
            fail('the spec edits clash with main; the stash is kept (git stash list).')
    else:
        git('pull', '--ff-only')

    # 3. Status, date, Index row.
    today = datetime.date.today().isoformat()
    path = os.path.join(ROOT, spec)
    text = open(path).read()
    m = re.match(r'---\n(.*?)\n---\n', text, re.S)
    if not m:
        fail(f'{spec} has no front matter.')
    front = m.group(1)
    front = re.sub(r'^status:.*$', 'status: adopted', front, count=1, flags=re.M)
    front = re.sub(r'^updated:.*$', f'updated: {today}', front, count=1, flags=re.M)
    text = f'---\n{front}\n---\n' + text[m.end():]
    open(path, 'w').write(text)
    spec_id = (re.search(r'^id:\s*(\S+)', front, re.M) or fail('the spec has no id.')).group(1)

    readme = os.path.join(ROOT, 'specs', 'README.md')
    link = '(' + os.path.relpath(spec, 'specs') + ')'
    lines = open(readme).read().split('\n')
    for i, line in enumerate(lines):
        if link in line and line.startswith('|'):
            cells = line.split('|')
            cells[-2] = ' adopted '
            lines[i] = '|'.join(cells)
    open(readme, 'w').write('\n'.join(lines))
    files = sorted(set(files) | {spec, 'specs/README.md'})

    subprocess.run(['npx', 'prettier', '--write', *files], cwd=ROOT, capture_output=True)

    # 4. Commit message: goal, then the ACs this adoption adds or changes.
    goal = re.search(r'^## Goal\s*\n+(.+?)(?:\n\n|\n#)', text, re.S | re.M)
    goal = ' '.join(goal.group(1).split()) if goal else ''
    is_new = git('ls-files', '--', spec).strip() == ''
    source = text if is_new else git('diff', 'HEAD', '--', spec)
    acs = []
    for line in source.splitlines():
        if not is_new and not line.startswith('+'):
            continue
        a = re.match(r'^\+?\s*- \[.\] (AC-\d+):\s*(.*?)\s*(\(check:.*)?$', line)
        if a:
            acs.append(f'- {a.group(1)}: {a.group(2)}')
    body = [f'Adopt spec: {spec_id}', '']
    if goal:
        body += [goal, '']
    if acs:
        body += acs + ['']
    body.append(coauthor)

    git('add', '--', *files)
    git('commit', '-q', '-m', '\n'.join(body))
    git('push', 'origin', 'main')
    sha = git('rev-parse', 'HEAD').strip()

    # 5. Hand-off marker for /build; guard off.
    os.makedirs(STATE, exist_ok=True)
    open(os.path.join(STATE, 'pending-build'), 'w').write(f'{spec}\n{sha}\n')
    try:
        os.remove(os.path.join(STATE, 'spec-session'))
    except FileNotFoundError:
        pass
    print(f'Adopted {spec_id} ({sha[:7]}).')


main()
