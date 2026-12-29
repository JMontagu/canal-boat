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
    redirect, a background job, a subshell, an expansion (other than * and ?) or an unclosed
    quote."""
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
        elif c in '<>&()[' or (c == '~' and word is None):
            return None
        # The shell expands braces into more words, any of which could be an option. git's @{1}
        # is left as it is.
        elif c == '{' and not (cmd[i - 1:i] == '@' and re.match(r'\{[\w:-]*\}', cmd[i:])):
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


def options(args, longs, shorts, valued=''):
    """Whether every option is on the list. Long ones must be spelled out, as git takes any
    unambiguous start of one. In a group of short ones, a letter in `valued` takes the rest."""
    for arg in args:
        if arg == '--':
            break
        if arg.startswith('--'):
            if arg[2:].split('=')[0] not in longs:
                return False
        elif arg.startswith('-'):
            for letter in arg[1:]:
                if letter not in shorts + valued:
                    return False
                if letter in valued:
                    break
    return True


GIT_READS = {'status', 'log', 'show', 'diff', 'blame', 'grep', 'shortlog', 'rev-parse', 'rev-list',
             'ls-files', 'ls-tree', 'cat-file', 'hash-object', 'merge-base', 'describe'}
GIT_LONG = set("""abbrev abbrev-commit abbrev-ref after all all-match always and author batch-check
    before branch break cached color committer count date decorate deleted diff-filter dirty
    error-unmatch exclude-standard extended-regexp files-with-matches files-without-match
    find-renames first-parent fixed-strings follow format full-history full-name full-tree
    function-context graph grep heading ignore-all-space ignore-space-change invert-grep
    is-ancestor left-right line-number line-porcelain long max-count max-depth merge-base merges
    modified name-only name-status no-color no-decorate no-ext-diff no-merges no-patch no-renames
    no-textconv no-walk not numstat oneline or others patch perl-regexp porcelain pretty
    regexp-ignore-case relative reverse root short shortstat show-current show-function
    show-toplevel since skip source stage staged stat summary tags unified until untracked
    untracked-files verify walk-reflogs word-diff""".split())
GIT_SHORT, GIT_VALUED = 'abcEFHhiIlmoPpqRrstuvWwz0123456789', 'ABCeGLMnSU'


def git(args):
    if args[:1] == ['--no-pager']:
        args = args[1:]
    if not args or args[0] not in GIT_READS:
        return False
    # -w writes the object for hash-object, and only ignores space or matches words elsewhere.
    shorts = GIT_SHORT.replace('w', '') if args[0] == 'hash-object' else GIT_SHORT
    return options(args[1:], GIT_LONG, shorts, GIT_VALUED)


RG_LONG = set("""after-context before-context color context count count-matches files
    files-with-matches files-without-match fixed-strings glob heading hidden ignore-case
    invert-match json line-number max-columns max-count max-depth multiline no-filename no-heading
    no-ignore only-matching regexp smart-case sort stats type type-not with-filename
    word-regexp""".split())
SORT_LONG = set("""field-separator human-numeric-sort ignore-case key numeric-sort reverse unique
    version-sort""".split())

# find's tests and the actions that only print. Its others run programs or write files.
FIND = set("""-name -iname -path -ipath -regex -iregex -type -maxdepth -mindepth -newer -size
    -mtime -mmin -empty -not -and -or -a -o -prune -print -print0 -printf -ls""".split())


def find(args):
    return all(a in FIND or not a.startswith('-') or re.fullmatch(r'-\d+[ckMG]?', a) for a in args)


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
    'find': find,
    'npx': prettier,
    'cd': lambda args: len(args) == 1,
    'date': lambda args: all(a.startswith('+') for a in args),
    'rg': lambda args: options(args, RG_LONG, 'cFHhIiLlNnoPSsUuvwx.0', 'ABCegmMtT'),
    'sort': lambda args: options(args, SORT_LONG, 'bfghnrsuV', 'kt'),
    'uniq': lambda args: all(a.startswith('-') for a in args),  # a second file is written
}

ALLOWED = ('cat, cd, cut, date, find (tests and printing), git (the commands that only read), grep, '
           'head, ls, nl, rg, sed -n (printing), sort, tail, tr, uniq, wc and npx prettier on '
           'specs/audits/, joined with |, &&, || or ;. No writing redirects, &, $, braces or '
           'subshells.')


def refused(cmd):
    """The first part of the command that is not a plain read, or None."""
    commands = split(cmd)
    if commands is None:
        return cmd
    for name, *args in commands:
        if not COMMANDS.get(name, lambda _: False)(args):
            return ' '.join([name, *args])
    return None
