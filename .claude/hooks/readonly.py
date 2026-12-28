"""Whether a shell command only reads, for the auditor (spec-guard.py).

The command is split into words and simple commands the way the shell would, so that quoted |, >
and ; are just text. Each simple command must then be on the list below. This is a guard against
slips, not against an agent set on getting round it.
"""

import re

OPERATOR = re.compile(r'&&|\|\||[;|\n]')
HARMLESS_REDIRECT = re.compile(r'(2>&1|[12]?>[ \t]*/dev/null)(?=$|[ \t\n;|&])')


def split(cmd):
    """The command's simple commands, each a list of words. None if it does anything else: a
    redirect, a background job, a subshell, an expansion or an unclosed quote."""
    commands, words, word = [], [], None
    quote, i = None, 0
    while i < len(cmd):
        c = cmd[i]
        if quote == "'":
            if c == "'":
                quote = None
            else:
                word += c
        elif c == '\\' and i + 1 < len(cmd):
            i += 1
            if cmd[i] != '\n':  # a continued line
                if quote and cmd[i] not in '"\\$`':
                    word += '\\'
                word = (word or '') + cmd[i]
        elif c == '`' or (c == '$' and (not quote or re.match(r'[\w({@*#?!$-]', cmd[i + 1:]))):
            return None
        elif quote:
            if c == '"':
                quote = None
            else:
                word += c
        elif c in '\'"':
            quote, word = c, word or ''
        elif word is None and c == '#':
            end = cmd.find('\n', i)
            i = len(cmd) if end < 0 else end
            continue
        elif word is None and (redirect := HARMLESS_REDIRECT.match(cmd, i)):
            i = redirect.end()
            continue
        elif (operator := OPERATOR.match(cmd, i)) or c in ' \t':
            if word is not None:
                words.append(word)
                word = None
            if operator:
                commands.append(words)
                words = []
                i = operator.end()
                continue
        elif c in '<>&()':
            return None
        else:
            word = (word or '') + c
        i += 1
    if quote:
        return None
    if word is not None:
        words.append(word)
    commands.append(words)
    return [c for c in commands if c]


def long_option(args, *banned):
    """Whether any argument is one of the banned long options, or an abbreviation of one."""
    names = (a.split('=')[0] for a in args)
    return any(n.startswith('--') and len(n) > 2 and b.startswith(n) for n in names for b in banned)


def short_option(args, letter):
    return any(a.startswith('-') and not a.startswith('--') and letter in a for a in args)


GIT_READS = {'status', 'log', 'show', 'diff', 'blame', 'grep', 'shortlog', 'rev-parse', 'rev-list',
             'ls-files', 'ls-tree', 'cat-file', 'hash-object', 'merge-base', 'describe'}


def git(args):
    if args[:1] == ['--no-pager']:
        args = args[1:]
    if not args or args[0] not in GIT_READS:
        return False
    sub, rest = args[0], args[1:]
    # git takes any unambiguous start of a long option. These write a file or run a program.
    if long_option(rest, '--output', '--ext-diff', '--textconv', '--filters',
                   '--open-files-in-pager'):
        return False
    if sub == 'grep' and short_option(rest, 'O'):
        return False
    return not (sub == 'hash-object' and short_option(rest, 'w'))


# One `sed -n` command: print a line, a /pattern/ or a range of them.
ADDRESS = r'(\d+|\$|/(\\.|[^/\\\n])*/)'
PRINT = rf'{ADDRESS}(,({ADDRESS}|\+\d+))?p'


def sed(args):
    """Only `sed -n`, printing."""
    quiet, scripts, rest = False, [], list(args)
    while rest and rest[0].startswith('-'):
        option = rest.pop(0)
        if option == '-n':
            quiet = True
        elif option == '-e' and rest:
            scripts.append(rest.pop(0))
        elif option != '-E':
            return False
    if not scripts and rest:
        scripts.append(rest.pop(0))
    if any(a.startswith('-') for a in rest):  # sed takes options after the files too
        return False
    return quiet and bool(scripts) and all(
        re.fullmatch(PRINT, part) for s in scripts for part in s.split(';'))


def prettier(args):
    return (len(args) > 2 and args[0] == 'prettier' and args[1] in ('--write', '--check')
            and all(re.fullmatch(r'specs/audits/[\w.-]+\.md', a) for a in args[2:]))


def any_args(_args):
    return True


COMMANDS = {
    **dict.fromkeys(('grep', 'cat', 'head', 'tail', 'wc', 'ls', 'nl', 'cut', 'tr'), any_args),
    'git': git,
    'sed': sed,
    'npx': prettier,
    'cd': lambda args: len(args) == 1,
    'date': lambda args: all(a.startswith('+') for a in args),
    'rg': lambda args: not long_option(args, '--pre', '--hostname-bin', '--search-zip')
    and not short_option(args, 'z'),
    'sort': lambda args: not long_option(args, '--output', '--compress-program')
    and not short_option(args, 'o'),
    'uniq': lambda args: all(a.startswith('-') for a in args),  # a second file is written
}


def refused(cmd):
    """The first part of the command that is not a plain read, or None."""
    commands = split(cmd)
    if commands is None:
        return cmd
    for name, *args in commands:
        if not COMMANDS.get(name, lambda _: False)(args):
            return ' '.join([name, *args])
    return None
