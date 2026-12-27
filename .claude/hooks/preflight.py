#!/usr/bin/env python3
"""Build pre-flight check: step 1 of /build (specs/process/build-preflight.md).

    preflight.py [spec path]   Check that /build is building the right spec, as adopted, from the
                               right base and in a fresh session; get onto the base, delete the
                               hand-off marker and list the ACs still to build. Any problem stops
                               it with one line on stderr and exit 1, changing nothing. If the spec
                               has a findings file (specs/audits/<id>.md), a last line gives its
                               path and the files in its code map that no longer match.
    preflight.py --session     SessionStart hook (startup|clear): the session is fresh.
    preflight.py --prompt      UserPromptSubmit and UserPromptExpansion hook: any prompt other
                               than /build (or /clear) ends the fresh session.

The hand-off marker .claude/state/pending-build (written by adopt.py): line 1 the spec path, line
2 the adopt commit, line 3 the adoption branch. The fresh flag is .claude/state/fresh-session.
Two sessions on one checkout share the flag: a rare case, accepted.
"""

import json
import os
import re
import subprocess
import sys

sys.dont_write_bytecode = True  # a __pycache__ here would leave the working tree dirty
from specfile import (AC_FORM, criteria, field, front_matter, newest_adoption,  # noqa: E402
                      remote_branches)

ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
STATE = os.path.join(ROOT, '.claude', 'state')
MARKER = os.path.join(STATE, 'pending-build')
FRESH = os.path.join(STATE, 'fresh-session')

start_branch = None  # set once the check has switched branch, so a stop can switch back


def fail(msg):
    if start_branch is not None:
        subprocess.run(['git', 'switch', '-q', start_branch], cwd=ROOT, capture_output=True)
    print(f'Not ready to build: {msg}', file=sys.stderr)
    sys.exit(1)


def run(*cmd):
    r = subprocess.run(list(cmd), cwd=ROOT, capture_output=True, text=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip()


def git(*args, why):
    code, out, err = run('git', *args)
    if code != 0:
        last = err.splitlines()[-1] if err else f'git {args[0]} failed'
        fail(f'{why} ({last}).')
    return out


def read_marker():
    try:
        lines = open(MARKER).read().splitlines()
    except FileNotFoundError:
        return None
    return (lines + ['', '', ''])[:3]


def code_map(text):
    """(path, fingerprint) for each file in a findings file's code map, or None if it can't be
    read. Each is a list item, "- `path` `fingerprint` what it does", which may run on."""
    section = re.search(r'^## Code map[ \t]*$(.*?)(?=^## |\Z)', text, re.M | re.S)
    items = []
    for line in section.group(1).splitlines() if section else []:
        if line.startswith('- '):
            items.append(line)
        elif items and line.startswith(' '):
            items[-1] += ' ' + line.strip()
    entries = [re.match(r'- `([^`]+)`\s+`([0-9a-f]{7,64})`', item) for item in items]
    # One bad entry would leave a file unchecked, and its findings taken for current.
    return [m.groups() for m in entries] if entries and all(entries) else None


def findings_line(spec_id):
    """What pre-flight says of the spec's findings file, or None if it has none. Contents are
    compared, not commits, so this still holds after a rebase, a merge or a squash."""
    path = f'specs/audits/{spec_id}.md'
    if not os.path.exists(os.path.join(ROOT, path)):
        return None
    try:
        with open(os.path.join(ROOT, path), encoding='utf-8') as f:
            entries = code_map(f.read())
    except (OSError, UnicodeError):
        entries = None
    if entries is None:
        return f"Findings: {path} has no code map that can be read, so trust none of it unchecked."
    stale = []
    for file, fingerprint in entries:
        code, now, _ = run('git', 'hash-object', '--', file)
        if code != 0 or not now.startswith(fingerprint):
            stale.append(file)
    if not stale:
        return f'Findings: {path}. Every file in its code map still matches.'
    return f'Findings: {path}. No longer matching its code map: {", ".join(stale)}.'


def check(arg):
    global start_branch

    # Which spec.
    marker = read_marker()
    if arg:
        spec = os.path.relpath(os.path.join(ROOT, arg), ROOT)
        sha = branch = None
        if marker and marker[0] == spec:
            sha, branch = marker[1] or None, marker[2] or None
    elif marker and marker[0]:
        spec, sha, branch = marker[0], marker[1] or None, marker[2] or None
    else:
        fail('no spec is waiting to be built. Which spec? Type /build <spec path>.')

    # Fresh context.
    if not os.path.exists(FRESH):
        fail('this session is not fresh. Type /clear, then /build.')

    # Clean working tree, before any branch switch.
    if git('status', '--porcelain', why='cannot read the working tree'):
        fail('the working tree has uncommitted changes. Commit or stash them, then /build.')

    # Base branch.
    git('fetch', '-q', 'origin', why='cannot fetch origin')
    if not branch:
        try:
            spec_id = field(front_matter(open(os.path.join(ROOT, spec)).read()), 'id')
        except FileNotFoundError:  # not on this branch: the id is the file's name
            spec_id = None
        spec_id = spec_id or os.path.splitext(os.path.basename(spec))[0]
    remote = remote_branches(git('ls-remote', '--heads', 'origin', why='cannot read origin'))
    if not branch:
        branch = newest_adoption(remote, spec_id)
    base = 'main'
    if branch in remote:
        code, state, err = run('gh', 'pr', 'view', branch, '--json', 'state', '--jq', '.state')
        if code != 0:
            fail(f'cannot read the PR for {branch} ({err or "gh failed"}).')
        if state == 'OPEN':
            base = branch
        elif state == 'CLOSED':
            fail(f'the adoption PR {branch} was closed without merging. Adopt the spec again '
                 'with /spec.')
        elif state != 'MERGED':
            fail(f'the adoption PR {branch} is in an unknown state: {state or "none"}.')

    current = git('branch', '--show-current', why='cannot read the current branch')
    git('switch', '-q', base, why=f'cannot switch to {base}')
    start_branch = current
    git('merge', '-q', '--ff-only', f'origin/{base}',
        why=f'{base} cannot be brought up to date with origin/{base}')

    # Unchanged since adoption.
    path = os.path.join(ROOT, spec)
    if not os.path.isfile(path):
        fail(f'{spec} does not exist on {base}.')
    if not sha:
        sha = git('log', '-1', '--format=%H', '--grep=^Adopt spec:', '--', spec,
                  why=f'cannot read the history of {spec}')
        if not sha:
            fail(f'{spec} has no "Adopt spec:" commit. Adopt it with /spec first.')
    if run('git', 'cat-file', '-e', f'{sha}^{{commit}}')[0] != 0:
        fail(f'the adopt commit {sha[:7]} is not in this repo.')
    if run('git', 'diff', '--quiet', sha, 'HEAD', '--', spec)[0] != 0:
        fail(f'{spec} has changed since it was adopted in {sha[:7]}. Adopt the new text with '
             f'/spec {spec}.')

    # Adopted.
    text = open(path).read()
    front = front_matter(text)
    status = field(front, 'status')
    if status != 'adopted':
        fail(f'{spec} has status {status or "none"}, not adopted.')

    acs = criteria(text)
    if not acs:
        fail(f'{spec} has no acceptance criteria that can be read. Write each one as '
             f'"{AC_FORM}" and adopt it again with /spec {spec}.')

    # Ready.
    start_branch = None
    try:
        os.remove(MARKER)
    except FileNotFoundError:
        pass
    spec_id = field(front, 'id') or spec
    print(f'Building {spec_id} ({spec}) from adopt commit {sha[:7]}, on {base}.')
    unbuilt = [f'- {ac}: {statement}' for ac, ticked, statement in acs if not ticked]
    if unbuilt:
        print('ACs not yet built (the scope of this build):')
        print('\n'.join(unbuilt))
    else:
        print('Every AC is already ticked.')
    findings = findings_line(spec_id)
    if findings:
        print(findings)


def is_build(data):
    """Whether a hook payload is /build (or /clear, which starts a fresh session anyway)."""
    name = data.get('command_name')
    if name is not None:
        return name.lstrip('/') in ('build', 'clear')
    prompt = (data.get('prompt') or '').strip()
    if re.match(r'/(build|clear)(\s|$)', prompt):
        return True
    return bool(re.search(r'<command-name>/?build</command-name>', prompt))


def main():
    args = sys.argv[1:]
    if args == ['--session']:
        sys.stdin.read()
        os.makedirs(STATE, exist_ok=True)
        open(FRESH, 'w').close()
    elif args == ['--prompt']:
        if not is_build(json.load(sys.stdin)):
            try:
                os.remove(FRESH)
            except FileNotFoundError:
                pass
    elif len(args) <= 1 and not (args and args[0].startswith('-')):
        check(args[0] if args else None)
    else:
        fail('usage: preflight.py [spec path]')


main()
