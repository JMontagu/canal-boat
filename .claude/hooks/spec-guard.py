#!/usr/bin/env python3
"""Keeps /spec to its scope (see .claude/skills/spec).

    spec-guard.py expand   UserPromptExpansion: typing /spec turns the guard on for that session,
                           by writing its session_id to .claude/state/spec-session.
    spec-guard.py tool     PreToolUse: in that session, until adopt.py turns the guard off:

  - Read, Grep, Glob: specs/, docs/, .claude/, top-level *.md, and anything outside the repo.
  - Edit, Write, NotebookEdit: specs/ only, or outside the repo.
  - Agent: auditor (the code audit) and Explore (a recheck) only. Calls from inside either may
    read anything. The auditor may write in specs/audits/ and nowhere else, and its Bash is an
    allowlist of read-only commands. Any other sub-agent may not write, and its Bash may not
    change git or .claude/state.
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
WHY = '/spec works from the specs only; the code is read by the auditor agent (step 4).'
AUDITS = 'specs/audits/'

READ_OK = ('specs/', 'docs/', '.claude/')
BASH_OK = [
    r'git status( [-\w=]+)*',
    r'git (diff|log)( [-\w=.~^]+)* -- specs(/[\w./-]*)?( specs(/[\w./-]*)?)*',
    r'ls( -\w+)*( specs(/[\w./-]*)?)+',
    r'date( \+\S+)?',
    r'npx prettier (--write|--check)( specs/[\w./-]+)+',
]
# The auditor's commands. Options are listed one by one: git takes --output=<file> (and any
# abbreviation of it), which writes, and `hash-object -w` does too.
ARG = r'[\w./][\w./~^@:=-]*'
LOG_OPT = (r'(--|-p|-n|-\d+|--oneline|--stat|--name-only|--name-status|--no-patch|--follow|--all'
           r'|--cached|--reverse|--grep=[\w.^:-]+|--since=[\w.-]+|--format=[%\w:-]+)')
AUDITOR_BASH_OK = [
    r'git status( [-\w=]+)*',
    rf'git (log|show|diff)( ({LOG_OPT}|{ARG}))*',
    rf'git rev-parse( (--short|--verify|--abbrev-ref|{ARG}))*',
    rf'git ls-files( (--|-s|--others|--exclude-standard|{ARG}))*',
    rf'git hash-object( --)?( {ARG})+',
    rf'ls( -\w+)*( {ARG})*',
    rf'wc( -[lwc]+)*( {ARG})*',
    r'date( \+\S+)?',
    r'npx prettier (--write|--check)( specs/audits/[\w.-]+\.md)+',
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


def bash_parts(cmd, allowed):
    """Deny unless every command in a compound command is on the list."""
    if re.search(r'[`<>]|\$\(', cmd):
        out('deny', f'{WHY} No redirects or substitutions while /spec runs.')
    for part in re.split(r'\s*(?:&&|\|\||;|\|)\s*', cmd):
        if part and not any(re.fullmatch(p, part) for p in allowed):
            out('deny', f'{WHY} Command not on the /spec allowlist: {part}')


def auditor(name, inp):
    """The auditor reads anything, and writes only its findings."""
    if name in ('Edit', 'Write', 'NotebookEdit', 'MultiEdit'):
        r = rel(inp.get('file_path') or inp.get('notebook_path'))
        if r is None or not r.startswith(AUDITS):
            out('deny', f'The auditor writes in {AUDITS} only.')
    elif name == 'Bash':
        bash_parts(inp.get('command', '').strip(), AUDITOR_BASH_OK)
    elif name in ('Agent', 'Task'):
        out('deny', 'The auditor starts no agents.')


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

    if sub and data.get('agent_type') == 'auditor':
        auditor(name, inp)
        return

    if name in ('Edit', 'Write', 'NotebookEdit', 'MultiEdit'):
        r = rel(inp.get('file_path') or inp.get('notebook_path'))
        if sub:
            out('deny', 'The audit is read-only.')
        if r is not None and not r.startswith('specs/'):
            out('deny', f'{WHY} Only specs/ can be changed, not {r}.')
        return

    if name in ('Agent', 'Task'):
        if sub or inp.get('subagent_type') not in ('auditor', 'Explore'):
            out('deny', f'{WHY} Only the auditor or an Explore sub-agent may be started.')
        return

    if sub:  # inside any other sub-agent: reads are fine; Bash must not change state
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
        bash_parts(cmd, BASH_OK)
        return


data = json.load(sys.stdin)
{'expand': expand, 'tool': tool}[sys.argv[1]](data)
