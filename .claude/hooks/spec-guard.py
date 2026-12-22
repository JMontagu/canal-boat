#!/usr/bin/env python3
"""Keeps /spec to its scope (see .claude/skills/spec).

    spec-guard.py expand   UserPromptExpansion: typing /spec turns the guard on for that session,
                           by writing its session_id to .claude/state/spec-session.
    spec-guard.py tool     PreToolUse: in that session, until adopt.py turns the guard off:

  - Read, Grep, Glob: specs/, docs/, .claude/, top-level *.md, and anything outside the repo.
  - Edit, Write, NotebookEdit: specs/ only, or outside the repo.
  - Agent: Explore only (the code audit). Calls from inside an Explore sub-agent may read
    anything, but not write, and their Bash may not change git or .claude/state.
  - Bash: an allowlist of read-only commands on specs/; no redirects or substitutions.
    `.claude/hooks/adopt.py` is allowed, with its quoted attribution lines, but Claude Code asks
    the owner first.

The owner can always lift the guard by hand: `! rm .claude/state/spec-session`. A guard left
behind by an abandoned /spec only matches its own session, so it blocks nothing elsewhere.
"""

import json
import os
import re
import sys

ROOT = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
MARKER = os.path.join(ROOT, '.claude', 'state', 'spec-session')
WHY = '/spec works from the specs only; the code is read by the Explore audit (step 4).'

READ_OK = ('specs/', 'docs/', '.claude/')
BASH_OK = [
    r'git status( [-\w=]+)*',
    r'git (diff|log)( [-\w=.~^]+)* -- specs(/[\w./-]*)?( specs(/[\w./-]*)?)*',
    r'ls( -\w+)*( specs(/[\w./-]*)?)+',
    r'date( \+\S+)?',
    r'npx prettier (--write|--check)( specs/[\w./-]+)+',
]
ADOPT = r'(\./)?(\S*/)?\.claude/hooks/adopt\.py .+'


def out(decision, reason):
    print(json.dumps({'hookSpecificOutput': {
        'hookEventName': 'PreToolUse', 'permissionDecision': decision,
        'permissionDecisionReason': reason}}))
    sys.exit(0)


def rel(p):
    """Path relative to the repo, '.' for the repo itself, None for outside it."""
    p = os.path.normpath(os.path.join(ROOT, p or '.'))
    if p == ROOT:
        return '.'
    return os.path.relpath(p, ROOT) if p.startswith(ROOT + os.sep) else None


def expand(data):
    if data.get('command_name', '').lstrip('/') == 'spec':
        os.makedirs(os.path.dirname(MARKER), exist_ok=True)
        open(MARKER, 'w').write(data.get('session_id', '') + '\n')


def tool(data):
    try:
        guarded = open(MARKER).read().strip()
    except FileNotFoundError:
        return
    if not guarded or data.get('session_id') != guarded:
        return
    name, inp = data.get('tool_name', ''), data.get('tool_input') or {}
    sub = data.get('agent_id')

    if name in ('Edit', 'Write', 'NotebookEdit', 'MultiEdit'):
        r = rel(inp.get('file_path') or inp.get('notebook_path'))
        if sub:
            out('deny', 'The audit is read-only.')
        if r is not None and not r.startswith('specs/'):
            out('deny', f'{WHY} Only specs/ can be changed, not {r}.')
        return

    if name in ('Agent', 'Task'):
        if sub or inp.get('subagent_type') != 'Explore':
            out('deny', f'{WHY} Only an Explore sub-agent may be started.')
        return

    if sub:  # inside the Explore audit: reads are fine; Bash must not change state
        if name == 'Bash' and re.search(
                r'\.claude/state|\bgit\s+(commit|push|switch|checkout|reset|stash|add|rm|restore)\b'
                r'|\brm\b|>', inp.get('command', '')):
            out('deny', 'The audit is read-only.')
        return

    if name == 'Read':
        r = rel(inp.get('file_path'))
        if r is None or r.startswith(READ_OK) or ('/' not in r and r.endswith('.md')):
            return
        out('deny', f'{WHY} Not allowed: {r}')

    if name in ('Grep', 'Glob'):
        r = rel(inp.get('path'))
        if r is None or r in ('specs', 'docs') or r.startswith(('specs/', 'docs/')):
            return
        out('deny', f'{WHY} Search specs/ or docs/ only (path: {r}).')

    if name == 'Bash':
        cmd = inp.get('command', '').strip()
        # The attribution lines carry <email>, so look for shell syntax only outside "...".
        bare = re.sub(r'"[^"$`\\]*"', '""', cmd)
        if re.fullmatch(ADOPT, cmd) and not re.search(r'[;&|`<>]|\$\(', bare):
            out('ask', 'Adopt this spec: commit it on a branch, open its PR, and start the build?')
        if re.search(r'[`<>]|\$\(', cmd):
            out('deny', f'{WHY} No redirects or substitutions while /spec runs.')
        for part in re.split(r'\s*(?:&&|\|\||;|\|)\s*', cmd):
            if part and not any(re.fullmatch(p, part) for p in BASH_OK):
                out('deny', f'{WHY} Command not on the /spec allowlist: {part}')
        return


data = json.load(sys.stdin)
{'expand': expand, 'tool': tool}[sys.argv[1]](data)
