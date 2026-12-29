#!/usr/bin/env python3
"""PreToolUse (Read): refuses a whole read of a large code file, which fills an agent's context.
It is to search, then read the part it needs. Specs and docs are read whole, so they are left
alone. Anything unexpected is let through."""

import json
import os
import sys

LIMIT = 400
CODE = ('.ts', '.py', '.sh')


def main():
    root = os.path.realpath(os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd())
    data = json.load(sys.stdin)
    inp = data.get('tool_input') or {}
    path = inp.get('file_path')
    if data.get('tool_name') != 'Read' or not path or inp.get('offset') or inp.get('limit'):
        return
    full = os.path.realpath(os.path.join(root, path))
    if not full.startswith(root + os.sep) or not full.endswith(CODE):
        return
    with open(full, 'rb') as f:
        lines = sum(1 for _ in f)
    if lines <= LIMIT:
        return
    reason = (f'{os.path.relpath(full, root)} has {lines} lines: too long to read whole. Find the '
              'place with Grep, then Read it with offset and limit.')
    print(json.dumps({'hookSpecificOutput': {
        'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
        'permissionDecisionReason': reason}}))


try:
    main()
except (OSError, ValueError, AttributeError):
    pass
