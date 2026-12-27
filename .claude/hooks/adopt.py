#!/usr/bin/env python3
"""Adopt a spec: the last step of /spec, run as one script so it is the same every time.

    .claude/hooks/adopt.py <spec path> "<Co-Authored-By line>" "<PR attribution line>"

1. Check, touching nothing: every changed file is under specs/, and the spec has front matter, an
   id and acceptance criteria that can be read.
2. Choose the branch. If the spec's newest adoption PR is still open, that branch, so the new text
   joins the same PR. Otherwise a new branch from origin/main: adopt-<id>, or adopt-<id>-2, -3 and
   so on if that name is taken. main itself never gets the commit: its rules want a pull request
   and a passing check.
3. Carry the spec edits onto it. The spec's findings file, specs/audits/<id>.md, goes too, and
   replaces any older one there. Set the spec's status to adopted and its updated date, and its row
   in the specs/README.md Index. Prettier, then commit as "Adopt spec: <id>", with the goal and the
   new or changed ACs in the body.
4. Push. A new branch becomes a gh stack of one with its PR open (gh stack submit --auto --open).
   Write the PR description. The owner merges it; /build stacks its own PRs on top of it.
5. Write the hand-off marker for /build (spec path, adopt SHA, branch), and turn off the /spec
   guard.

A stop before the commit puts everything back: branches, uncommitted edits and stash list.

spec-guard.py makes Claude Code ask the owner before this runs.
"""

import datetime
import os
import re
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True  # a __pycache__ here would leave the working tree dirty
from specfile import (AC_FORM, adoption_number, criteria, field, front_matter,  # noqa: E402
                      newest_adoption, remote_branches)

ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
STATE = os.path.join(ROOT, '.claude', 'state')


def fail(msg):
    print(f'Not adopted: {msg}', file=sys.stderr)
    sys.exit(1)


def run(*cmd):
    r = subprocess.run(list(cmd), cwd=ROOT, capture_output=True, text=True)
    return r.returncode == 0, (r.stdout + r.stderr).strip()


def git(*args, why=None):
    r = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True)
    if r.returncode != 0:
        fail(why or f'git {" ".join(args)} failed:\n{r.stderr.strip()}')
    return r.stdout


def text_at(ref, path):
    """A file as it is at a commit, or '' if it isn't there."""
    r = subprocess.run(['git', 'show', f'{ref}:{path}'], cwd=ROOT, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ''


def changed_files():
    out = git('status', '--porcelain', '-z', '--no-renames', '--untracked-files=all')
    return [entry[3:] for entry in out.split('\0') if entry]


def changed_criteria(old, new):
    """The ACs in `new` that `old` lacks or words differently, as '- AC-n: ...' lines."""
    before = {ac: statement for ac, _, statement in criteria(old)}
    return [f'- {ac}: {statement}' for ac, _, statement in criteria(new)
            if before.get(ac) != statement]


class Checkout:
    """The owner's checkout while the edits move to another branch: undo() puts it all back."""

    def __init__(self):
        self.branch = git('branch', '--show-current').strip()
        self.head = git('rev-parse', 'HEAD').strip()
        self.stash = None
        self.aside = None  # (path, contents) of a file carried across by hand
        self.target = None  # the branch being adopted on
        self.target_was = None  # its commit before, or None if this run makes it

    def set_aside(self, path):
        """Take a changed file out of the tree, to be put back over whatever the target branch
        has: a stash of it would clash with an older one there."""
        full = os.path.join(ROOT, path)
        if path not in changed_files() or not os.path.isfile(full):
            return
        with open(full, 'rb') as f:
            self.aside = (path, f.read())
        git('reset', '-q', 'HEAD', '--', path)
        if run('git', 'cat-file', '-e', f'HEAD:{path}')[0]:
            git('checkout', '-q', 'HEAD', '--', path)
        else:
            os.remove(full)

    def put_back(self):
        if not self.aside:
            return
        path, contents = self.aside
        full = os.path.join(ROOT, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, 'wb') as f:
            f.write(contents)

    def stash_edits(self):
        # Every change is under specs/ (checked), so this takes the spec edits and nothing else.
        git('stash', 'push', '-q', '--include-untracked')
        self.stash = git('rev-parse', 'stash@{0}').strip()

    def move_to(self, target, exists):
        ok, tip = run('git', 'rev-parse', '-q', '--verify', f'refs/heads/{target}')
        self.target, self.target_was = target, tip if ok else None
        if exists:
            git('switch', '-q', target, why=f'cannot switch to {target}.')
            git('merge', '-q', '--ff-only', f'origin/{target}',
                why=f'your local {target} has diverged from origin/{target}. Sort that out first.')
        else:
            git('switch', '-q', '--no-track', '-c', target, 'origin/main')

    def _stash_ref(self):
        shas = git('stash', 'list', '--format=%H').split()
        return f'stash@{{{shas.index(self.stash)}}}'

    def drop_stash(self):
        git('stash', 'drop', '-q', self._stash_ref())

    def undo(self):
        if not self.stash:
            self.put_back()
            return
        # The edits are safe in the stash; what is in the tree now is this script's own work.
        run('git', 'reset', '-q', '--hard')
        run('git', 'clean', '-fdq', '--', 'specs')
        on = run('git', 'branch', '--show-current')[1]
        if self.target_was and on == self.target:
            run('git', 'reset', '-q', '--hard', self.target_was)
        back = [self.branch] if self.branch else ['--detach', self.head]
        ok, msg = run('git', 'switch', '-q', *back)
        if ok and self.target and not self.target_was:
            run('git', 'branch', '-q', '-D', self.target)
        if ok:
            ok, msg = run('git', 'stash', 'pop', '-q', '--index', self._stash_ref())
        self.put_back()
        if not ok:
            print(f'Your edits could not be put back; they are in git stash list:\n{msg}',
                  file=sys.stderr)


def choose_branch(spec_id):
    """(branch, whether its PR is open, the newest earlier adoption branch if closed unmerged)."""
    remote = remote_branches(git('ls-remote', '--heads', 'origin'))
    newest = newest_adoption(remote, spec_id)
    closed = None
    if newest:
        ok, state = run('gh', 'pr', 'view', newest, '--json', 'state', '--jq', '.state')
        if not ok:
            fail(f'cannot read the PR for {newest}, an earlier adoption of this spec:\n{state}')
        if state == 'OPEN':
            return newest, True, None
        if state == 'CLOSED':
            closed = newest
        elif state != 'MERGED':
            fail(f'the PR for {newest} is in an unknown state: {state or "none"}.')
    local = git('branch', '--format=%(refname:short)').split()
    last = max([adoption_number(b, spec_id) or 0 for b in remote + local], default=0)
    return f'adopt-{spec_id}' + (f'-{last + 1}' if last else ''), False, closed


def write_adopted(spec):
    """Set the spec's status and date, and its Index row; tidy the files. Returns the new text."""
    path = os.path.join(ROOT, spec)
    text = open(path).read()
    front = front_matter(text)
    rest = text[len(f'---\n{front}\n---\n'):]
    today = datetime.date.today().isoformat()
    front = re.sub(r'^status:.*$', 'status: adopted', front, count=1, flags=re.M)
    front = re.sub(r'^updated:.*$', f'updated: {today}', front, count=1, flags=re.M)
    open(path, 'w').write(f'---\n{front}\n---\n{rest}')

    readme = os.path.join(ROOT, 'specs', 'README.md')
    link = '(' + os.path.relpath(spec, 'specs') + ')'
    lines = open(readme).read().split('\n')
    for i, line in enumerate(lines):
        if link in line and line.startswith('|'):
            cells = line.split('|')
            cells[-2] = ' adopted '
            lines[i] = '|'.join(cells)
    open(readme, 'w').write('\n'.join(lines))

    files = [f for f in changed_files() if os.path.exists(os.path.join(ROOT, f))]
    subprocess.run(['npx', 'prettier', '--write', *files], cwd=ROOT, capture_output=True)
    return open(path).read()


def main():
    if len(sys.argv) != 4:
        fail('usage: adopt.py <spec path> "<Co-Authored-By line>" "<PR attribution line>"')
    spec, coauthor, pr_footer = sys.argv[1], sys.argv[2].strip(), sys.argv[3].strip()
    spec = os.path.relpath(os.path.join(ROOT, spec), ROOT)
    if not spec.startswith('specs/') or not spec.endswith('.md'):
        fail(f'{spec} is not a spec under specs/.')
    if not coauthor.startswith('Co-Authored-By:'):
        fail('the second argument must be the Co-Authored-By line.')
    if not pr_footer:
        fail('the third argument must be the PR attribution line.')

    # 1. Checks that touch nothing.
    files = changed_files()
    others = [f for f in files if not f.startswith('specs/')]
    if others:
        fail('files outside specs/ have changed; they are the owner\'s work:\n  ' + '\n  '.join(others))
    if spec not in files:
        fail(f'{spec} has no changes to adopt.')
    if not os.path.isfile(os.path.join(ROOT, spec)):
        fail(f'{spec} has been deleted.')
    text = open(os.path.join(ROOT, spec)).read()
    front = front_matter(text)
    if not front:
        fail(f'{spec} has no front matter.')
    spec_id = field(front, 'id') or fail('the spec has no id.')
    if not criteria(text):
        fail(f'{spec} has no acceptance criteria that can be read. Write each one as:\n  {AC_FORM}')

    # 2. The branch.
    git('fetch', '-q', 'origin')
    branch, amending, closed = choose_branch(spec_id)
    base = f'origin/{branch}' if amending else 'origin/main'

    # 3. The commit. Until it is made, any stop puts the checkout back as it was.
    checkout = Checkout()
    try:
        checkout.set_aside(f'specs/audits/{spec_id}.md')
        checkout.stash_edits()
        checkout.move_to(branch, exists=amending)
        if closed and checkout.branch == closed:
            # The edits were made on top of an adoption that never merged: bring its text along,
            # in a passing commit that the reset below folds into the new one.
            extra = git('diff', '--name-only', f'origin/main...{checkout.head}').splitlines()
            if any(not f.startswith('specs/') for f in extra):
                fail(f'{closed} was closed without merging and changes more than specs/.')
            clash = f'the text on {closed} clashes with main. Make the edits on main instead.'
            git('merge', '-q', '--squash', checkout.head, why=clash)
            git('commit', '-q', '--no-verify', '--allow-empty', '-m', 'wip')
        git('stash', 'apply', '-q', checkout.stash,
            why=f'the spec edits clash with {base}. They are back as they were; make them on '
                f'{branch if amending else "main"} instead.')
        checkout.put_back()
        text = write_adopted(spec)
        if not amending:
            git('reset', '-q', '--soft', 'origin/main')
        goal = re.search(r'^## Goal\s*\n+(.+?)(?:\n\n|\n#)', text, re.S | re.M)
        goal = ' '.join(goal.group(1).split()) if goal else ''
        body = [f'Adopt spec: {spec_id}', '']
        if goal:
            body += [goal, '']
        acs = changed_criteria(text_at('HEAD', spec), text)
        if acs:
            body += acs + ['']
        body.append(coauthor)
        git('add', '-A', '--', 'specs')
        git('commit', '-q', '-m', '\n'.join(body))
    except BaseException:
        checkout.undo()
        raise
    checkout.drop_stash()
    sha = git('rev-parse', 'HEAD').strip()

    # 4. Pushed, with its PR open. Past this point the commit is safe on its branch, and main is
    # untouched, so a failure only needs the step finished by hand.
    left = f'The commit {sha[:7]} is on {branch}; main is untouched.'
    if amending:
        ok, msg = run('git', 'push', '-q', 'origin', branch)
        if not ok:
            fail(f'git push failed:\n{msg}\n{left}')
    else:
        run('git', 'fetch', '-q', '.', 'origin/main:main')  # keep local main up to date, if it can be
        ok, msg = run('gh', 'stack', 'init', branch)
        if not ok:
            fail(f'gh stack init {branch} failed:\n{msg}\n{left}')
        ok, msg = run('gh', 'stack', 'submit', '--auto', '--open')
        if not ok:
            fail(f'gh stack submit failed:\n{msg}\n{left}')
    ok, url = run('gh', 'pr', 'view', branch, '--json', 'url', '--jq', '.url')
    if not ok:
        fail(f'no PR found for {branch}:\n{url}\n{left}')
    pr_body = [f'Adopts the spec `{spec}`. Specs only, no code.', '']
    if goal:
        pr_body += [f'**Goal:** {goal}', '']
    acs = changed_criteria(text_at('origin/main', spec), text)
    if acs:
        pr_body += ['Acceptance criteria this adoption adds or changes:', ''] + acs + ['']
    pr_body += ['/build stacks the implementation on top of this PR.', '', pr_footer, '']
    with tempfile.NamedTemporaryFile('w', suffix='.md', delete=False) as f:
        f.write('\n'.join(pr_body))
    ok, msg = run('gh', 'pr', 'edit', branch, '--body-file', f.name)
    os.remove(f.name)
    if not ok:
        print(f'The PR description was not written:\n{msg}', file=sys.stderr)
    above = ''
    if amending:
        ok, numbers = run('gh', 'pr', 'list', '--base', branch, '--state', 'open',
                          '--json', 'number', '--jq', '.[].number')
        if ok and numbers:
            prs = ', '.join(f'#{n}' for n in numbers.split())
            above = f' Stacked on it: {prs}. Run gh stack sync to bring the stack up to date.'

    # 5. Hand-off marker for /build; guard off.
    os.makedirs(STATE, exist_ok=True)
    open(os.path.join(STATE, 'pending-build'), 'w').write(f'{spec}\n{sha}\n{branch}\n')
    try:
        os.remove(os.path.join(STATE, 'spec-session'))
    except FileNotFoundError:
        pass
    print(f'Adopted {spec_id} ({sha[:7]}) in {url}.{above}')


main()
