#!/usr/bin/env python3
"""Pull requests and GitHub stacks over the REST API (docs/process/pull-requests.md).

    pulls.py submit <branch>...     Bottom of the stack first: push the branches, open a PR for
                                    each on the one below (the lowest on main), and stack them.
    pulls.py body <pr> <file>       Set a PR's description.
    pulls.py comment <pr> <file>    Comment on a PR.
    pulls.py view <pr>              The PR and the rest of its stack.

<pr> is a number or a branch. Cloud sessions refuse GitHub's GraphQL API, which `gh pr` and most
of `gh stack` use, so everything here is `gh api` on a REST path, the same there and locally.
"""

import json
import os
import subprocess
import sys

sys.dont_write_bytecode = True  # a __pycache__ here would leave the working tree dirty
ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()


class Refused(Exception):
    pass


def run(*cmd, stdin=None):
    r = subprocess.run(cmd, cwd=ROOT, input=stdin, capture_output=True, text=True)
    if r.returncode != 0:
        raise Refused((r.stderr or r.stdout).strip() or f'{cmd[0]} failed')
    return r.stdout.strip()


def api(method, path, payload=None):
    cmd = ['gh', 'api', '-X', method, 'repos/{owner}/{repo}/' + path]
    if payload is None:
        return json.loads(run(*cmd))
    return json.loads(run(*cmd, '--input', '-', stdin=json.dumps(payload)))


def state(pr):
    """OPEN, MERGED or CLOSED."""
    return 'MERGED' if pr.get('merged_at') else pr['state'].upper()


def find(branch):
    """The branch's open PR, or else its newest, or None."""
    prs = api('GET', f'pulls?state=all&head={{owner}}:{branch}')
    return next((p for p in prs if p['state'] == 'open'), prs[0] if prs else None)


def finished(branch, pr):
    """Whether the branch holds nothing beyond its merged PR. A name can be used again, with new
    commits, and then it needs a new PR."""
    if not pr or state(pr) != 'MERGED':
        return False
    r = subprocess.run(['git', 'merge-base', '--is-ancestor', branch, pr['head']['sha']],
                       cwd=ROOT, capture_output=True)
    return r.returncode == 0


def resolve(pr):
    """The PR named by a number or a branch."""
    if pr.isdigit():
        return api('GET', f'pulls/{pr}')
    found = find(pr)
    if not found:
        raise Refused(f'no pull request from {pr}')
    return found


def above(branch):
    """The numbers of the open PRs based on a branch."""
    return [p['number'] for p in api('GET', f'pulls?state=open&base={branch}')]


def create(head, base, title, body=''):
    return api('POST', 'pulls', {'title': title, 'head': head, 'base': base, 'body': body})


def line(pr):
    return (f"#{pr['number']} {state(pr).lower()} {pr['head']['ref']} -> {pr['base']['ref']} "
            f"{pr['html_url']}")


def stack_of(pr):
    stack = api('GET', f"pulls/{pr['number']}").get('stack')
    return stack and stack['number']


def submit(branches):
    """Push, open or retarget each PR, and put them in one stack. Returns the PRs."""
    found = [find(b) for b in branches]
    for branch, pr in zip(branches, found):
        if finished(branch, pr):
            raise Refused(f'{branch} has already merged: leave it out.')
    run('git', 'push', '-q', '--atomic', '--force-with-lease', '-u', 'origin', *branches)
    prs, base = [], 'main'
    for i, (branch, pr) in enumerate(zip(branches, found)):
        if not pr or state(pr) != 'OPEN':
            subjects = run('git', 'log', '--reverse', '--format=%s', f'origin/{base}..{branch}', '--')
            pr = create(branch, base, subjects.split('\n')[0] or branch)
        elif i and pr['base']['ref'] != base:
            pr = api('PATCH', f"pulls/{pr['number']}", {'base': base})
        prs.append(pr)
        base = branch
    if len(prs) > 1:  # a stack needs two
        stacks = [stack_of(p) for p in prs]
        stack = next((s for s in stacks if s), None)
        loose = [p['number'] for p, s in zip(prs, stacks) if not s]
        if not stack:
            api('POST', 'stacks', {'pull_requests': loose})
        elif loose:
            api('POST', f'stacks/{stack}/add', {'pull_requests': loose})
    return prs


def main(args):
    command, rest = args[0] if args else None, args[1:]
    if command == 'submit' and rest:
        for pr in submit(rest):
            print(line(pr))
    elif command in ('body', 'comment') and len(rest) == 2:
        number = resolve(rest[0])['number']
        with open(os.path.join(ROOT, rest[1]), encoding='utf-8') as f:
            text = f.read()
        if command == 'body':
            api('PATCH', f'pulls/{number}', {'body': text})
        else:
            api('POST', f'issues/{number}/comments', {'body': text})
    elif command == 'view' and len(rest) == 1:
        pr = resolve(rest[0])
        stack = stack_of(pr)
        for p in api('GET', f'stacks/{stack}')['pull_requests'] if stack else [pr]:
            # A stack lists its PRs in short form.
            print(line(api('GET', f"pulls/{p['number']}")))
    else:
        raise Refused(__doc__)


if __name__ == '__main__':
    try:
        main(sys.argv[1:])
    except (Refused, OSError) as e:
        print(e, file=sys.stderr)
        sys.exit(1)
