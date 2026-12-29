#!/usr/bin/env python3
"""A stand-in for `gh api`, holding pull requests and stacks in ../gh.json beside its bin folder.
Only the REST calls .claude/hooks/pulls.py makes. FAKE_FAIL names a call to fail by how it starts,
such as "POST pulls"."""

import json
import os
import sys
from urllib.parse import parse_qs, urlsplit

DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'gh.json')


def stop(msg):
    print(msg, file=sys.stderr)
    sys.exit(1)


def load():
    try:
        with open(DB) as f:
            return json.load(f)
    except FileNotFoundError:
        return {'prs': [], 'stacks': 0, 'comments': []}


def shown(pr):
    return {'number': pr['number'], 'title': pr['title'], 'body': pr['body'],
            'state': 'open' if pr['state'] == 'OPEN' else 'closed',
            'merged_at': '2026-01-01' if pr['state'] == 'MERGED' else None,
            'head': {'ref': pr['head'], 'sha': pr.get('sha', '')}, 'base': {'ref': pr['base']},
            'stack': {'number': pr['stack']} if pr['stack'] else None,
            'html_url': f"https://example.invalid/{pr['head']}"}


def main():
    args = sys.argv[1:]
    if args[:2] != ['api', '-X']:
        stop(f'unexpected: gh {" ".join(args)}')
    method, url = args[2], urlsplit(args[3].removeprefix('repos/{owner}/{repo}/'))
    path, query = url.path.split('/'), {k: v[0] for k, v in parse_qs(url.query).items()}
    fail = os.environ.get('FAKE_FAIL')
    if fail and f'{method} {url.path}'.startswith(fail):
        stop('stand-in failure')
    body = json.load(sys.stdin) if '--input' in args else {}
    db = load()
    prs = {pr['number']: pr for pr in db['prs']}

    def stack(number):
        return {'number': number,
                'pull_requests': [shown(p) for p in db['prs'] if p['stack'] == number]}

    if path == ['pulls'] and method == 'GET':
        found = [p for p in db['prs']
                 if ('head' not in query or p['head'] == query['head'].split(':', 1)[1])
                 and ('base' not in query or p['base'] == query['base'])
                 and (query.get('state', 'open') == 'all' or p['state'] == 'OPEN')]
        out = [shown(p) for p in reversed(found)]
    elif path == ['pulls']:
        pr = {'number': len(prs) + 1, 'state': 'OPEN', 'stack': None, 'body': '', **body}
        db['prs'].append(pr)
        out = shown(pr)
    elif path[0] == 'pulls':
        pr = prs[int(path[1])]
        pr.update(body)
        out = shown(pr)
    elif path[0] == 'stacks' and method == 'GET':
        out = stack(int(path[1]))
    elif path[0] == 'stacks':
        numbers = body['pull_requests']
        if len(path) == 1:
            if len(numbers) < 2:
                stop('2 items required')
            db['stacks'] += 1
        number = int(path[1]) if len(path) > 1 else db['stacks']
        for n in numbers:
            prs[n]['stack'] = number
        out = stack(number)
    elif path[0] == 'issues':
        db['comments'].append([int(path[1]), body['body']])
        out = {}
    else:
        stop(f'unexpected: {method} {url.path}')
    with open(DB, 'w') as f:
        json.dump(db, f)
    print(json.dumps(out))


main()
