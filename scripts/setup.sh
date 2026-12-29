#!/bin/bash
# Set up this repo's tools, on a local machine or in a cloud session: `npm run setup`.
# Node must already be the version in .nvmrc (`nvm install`; the cloud hook installs it).
# Installs the locked npm packages and, on a local machine only, Playwright's Chromium (a cloud
# container has its own) and `gh stack`, which the owner merges with.
set -euo pipefail

cd "$(dirname "$0")/.."

GH_STACK_VERSION=v0.3.0

want="$(tr -d 'v[:space:]' <.nvmrc)"
have="$(node -v 2>/dev/null | tr -d v || true)"
if [ "${have%%.*}" != "${want%%.*}" ]; then
  echo "setup: need Node $want (.nvmrc), found ${have:-none}. Run: nvm install" >&2
  exit 1
fi

# npm packages: only when the lockfile, Node or this script has changed.
hashes=node_modules/.setup.sha256
stamp() { echo "$have" && cat .nvmrc package.json package-lock.json scripts/setup.sh; }
if [ "$(cat "$hashes" 2>/dev/null)" != "$(stamp | cksum)" ]; then
  rm -f "$hashes"
  npm ci --no-audit --no-fund
  stamp | cksum >"$hashes"
fi

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  npx playwright install chromium
  # gh stack (docs/process/pull-requests.md), pinned. Cloud sessions use .claude/hooks/pulls.py.
  # Anything missing here only matters for pull requests and the repo's Claude hooks, so warn.
  if ! command -v gh >/dev/null; then
    echo "setup: gh not found; install it for pull requests (https://cli.github.com)" >&2
  elif ! gh extension list | grep -q 'gh[ -]stack'; then
    gh extension install github/gh-stack --pin "$GH_STACK_VERSION" ||
      echo "setup: could not install gh stack; run 'gh auth login' and try again" >&2
  fi
  command -v python3 >/dev/null || echo "setup: python3 not found; .claude/hooks needs it" >&2
fi
