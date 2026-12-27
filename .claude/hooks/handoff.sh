#!/bin/bash
# Spec -> build hand-off (see AGENTS.md "The loop").
#   handoff.sh stop     Stop hook: once /spec has adopted a spec, type /clear, /model sonnet and
#                       /build into this iTerm2 session. /spec runs on Opus and /build on Sonnet;
#                       typing /model also makes that the default for new sessions.
#   handoff.sh session  SessionStart hook (startup|clear): remind the owner a spec is waiting.
#                       (preflight.py --session marks the session fresh, marker or not.)
# The marker .claude/state/pending-build: line 1 the spec path, line 2 the adopt commit, line 3 the
# adoption branch (all by adopt.py); then "handed-off" (Stop, so it fires once). /build's
# pre-flight check (preflight.py) deletes it.

cat >/dev/null # hook payload on stdin is not needed
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
marker="$root/.claude/state/pending-build"
it2="$HOME/.config/iterm2/it2"

[ -f "$marker" ] || exit 0
spec="$(head -n 1 "$marker")"

say() { printf '{"systemMessage": "%s"}\n' "$1"; }

case "$1" in
stop)
  grep -qx 'handed-off' "$marker" && exit 0
  echo 'handed-off' >>"$marker"
  session="${ITERM_SESSION_ID#*:}"
  if [ -z "$session" ] || [ ! -x "$it2" ]; then
    say "Adopted $spec. Type /clear, then /model sonnet, then /build."
    exit 0
  fi
  # Typed after this turn ends, so Claude Code is idle at the prompt.
  nohup bash -c '
    sleep 1.5
    "$0" session run "/clear" -s "$1" || exit 1
    sleep 2.5
    "$0" session run "/model sonnet" -s "$1" || exit 1
    sleep 2.5
    "$0" session run "/build" -s "$1"
  ' "$it2" "$session" >/dev/null 2>&1 &
  ;;
session)
  say "Adopted spec $spec is waiting to be built: type /build."
  ;;
esac
exit 0
