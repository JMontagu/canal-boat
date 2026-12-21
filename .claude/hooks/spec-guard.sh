#!/bin/bash
# PreToolUse guard for /spec (see .claude/skills/spec): while a spec is being explored, the main
# conversation reads specs and docs only. The code audit runs in a sub-agent, which is let through.
#
# /spec writes its session id to .claude/state/spec-session and removes it at Adopt. Only that
# session is guarded, so a stale file (an abandoned /spec, or a later session after /clear) blocks
# nothing. Calls from sub-agents carry agent_id and are always allowed.
#
# Allowed in the guarded session: Read of specs/, docs/, .claude/, top-level *.md, and anything
# outside the repo; Grep/Glob under specs/ or docs/; Bash that names none of the code folders.
# Bash is checked by a plain match on the command, not parsed: good enough to stop drift, not a
# sandbox.

input="$(cat)"
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
marker="$root/.claude/state/spec-session"
[ -f "$marker" ] || exit 0

field() { jq -r "$1 // empty" <<<"$input"; }
[ "$(field .session_id)" = "$(head -n 1 "$marker")" ] || exit 0
[ -n "$(field .agent_id)" ] && exit 0

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse",
    permissionDecision: "deny", permissionDecisionReason: $r}}'
  exit 0
}
why="/spec explores from the specs only. The code is read by the audit sub-agent (step 4)."

# Path relative to the repo, or "" for outside it.
rel() {
  local p="$1"
  [ -z "$p" ] && p="$root"
  case "$p" in /*) ;; *) p="$root/$p" ;; esac
  case "$p" in "$root") echo "." ;; "$root"/*) echo "${p#"$root"/}" ;; *) echo "" ;; esac
}

tool="$(field .tool_name)"
case "$tool" in
Read)
  r="$(rel "$(field .tool_input.file_path)")"
  case "$r" in
  "" | specs/* | docs/* | .claude/*) exit 0 ;;
  */*) deny "$why Not allowed: $r" ;;
  *.md) exit 0 ;;
  *) deny "$why Not allowed: $r" ;;
  esac
  ;;
Grep | Glob)
  r="$(rel "$(field .tool_input.path)")"
  case "$r" in
  "" | specs | specs/* | docs | docs/*) exit 0 ;;
  *) deny "$why Search only specs/ or docs/ (path: ${r})." ;;
  esac
  ;;
Bash)
  if grep -Eq '(^|[^[:alnum:]_.-])(src|tests|e2e|qa|studio\.html)([/ ]|$)' <<<"$(field .tool_input.command)"; then
    deny "$why This command names a code folder."
  fi
  ;;
esac
exit 0
