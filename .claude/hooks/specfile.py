"""What adopt.py and preflight.py both need to know about a spec: how its front matter and
acceptance criteria are read, and how its adoption branches are named. Shared, so a spec that one
of them accepts is never misread by the other.
"""

import re

AC_FORM = '- [ ] AC-1: <a checkable statement>. (check: <how>)'


def front_matter(text):
    m = re.match(r'---\n(.*?)\n---\n', text, re.S)
    return m.group(1) if m else ''


def field(front, name):
    m = re.search(rf'^{name}:\s*(\S+)', front, re.M)
    return m.group(1) if m else None


def criteria(text):
    """The spec's ACs in order, as (id, ticked, statement), without their (check: ...)."""
    found, current = [], None
    for line in text.splitlines() + ['']:
        if current and re.match(r'^\s{4,}\S', line):  # the statement runs on
            current[2] += ' ' + line.strip()
            continue
        if current:
            found.append((current[0], current[1], re.split(r'\s*\(check:', current[2])[0].strip()))
            current = None
        m = re.match(r'^\s*- \[([ xX])\] (AC-\d+):\s*(.*)$', line)
        if m:
            current = [m.group(2), m.group(1) != ' ', m.group(3)]
    return found


def adoption_number(branch, spec_id):
    """1 for adopt-<id>, n for adopt-<id>-<n>, None for any other branch."""
    m = re.fullmatch(rf'adopt-{re.escape(spec_id)}(?:-(\d+))?', branch)
    return int(m.group(1) or 1) if m else None


def newest_adoption(branches, spec_id):
    """The latest of the spec's adoption branches, or None."""
    ours = [b for b in branches if adoption_number(b, spec_id)]
    return max(ours, key=lambda b: adoption_number(b, spec_id), default=None)


def remote_branches(ls_remote):
    """Branch names from the output of `git ls-remote --heads`."""
    return [line.split('refs/heads/', 1)[1] for line in ls_remote.splitlines()
            if 'refs/heads/' in line]
