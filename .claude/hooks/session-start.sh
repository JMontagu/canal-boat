#!/bin/bash
# SessionStart hook: set up a Claude Code cloud container for this repo, whichever cloud
# environment the session runs in. It does nothing on a person's own machine.
# Installs: Node at the version in .nvmrc, the locked npm packages, and `gh stack`.
# Playwright uses the container's Chromium.
set -euo pipefail

[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}"

GH_STACK_VERSION=v0.3.0

# Node: the version CI uses, checked against nodejs.org's published checksums.
node_version="v$(tr -d 'v[:space:]' <.nvmrc)"
case "$(uname -m)" in
  x86_64) arch=x64 ;;
  aarch64) arch=arm64 ;;
  *) echo "session-start: no Node build for $(uname -m)" >&2 && exit 1 ;;
esac
node_dir="/opt/node-$node_version"
if [ ! -x "$node_dir/bin/node" ]; then
  tarball="node-$node_version-linux-$arch.tar.xz"
  tmp="$(mktemp -d)"
  curl -fsSL --retry 3 -o "$tmp/$tarball" "https://nodejs.org/dist/$node_version/$tarball"
  curl -fsSL --retry 3 -o "$tmp/SHASUMS256.txt" "https://nodejs.org/dist/$node_version/SHASUMS256.txt"
  (cd "$tmp" && grep " $tarball\$" SHASUMS256.txt | sha256sum --check --status)
  mkdir "$tmp/node"
  tar -xJf "$tmp/$tarball" -C "$tmp/node" --strip-components=1
  mv "$tmp/node" "$node_dir"
  rm -rf "$tmp"
fi
export PATH="$node_dir/bin:$PATH"
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PATH=\"$node_dir/bin:\$PATH\"" >>"$CLAUDE_ENV_FILE"
fi

# Playwright: the container's Chromium may not be the build the lockfile's Playwright expects, so
# the Playwright configs take this path instead.
if [ -x /opt/pw-browsers/chromium ] && [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  echo "export PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium" >>"$CLAUDE_ENV_FILE"
fi

# npm packages: only when the lockfile, Node or this script has changed.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  npm ci --no-audit --no-fund
  sha256sum .claude/hooks/session-start.sh .nvmrc package.json package-lock.json >"$hashes"
fi

# gh stack (docs/process/pull-requests.md), built from its pinned release through the Go proxy.
# Its commands that call GitHub's GraphQL API are refused by the cloud GitHub proxy.
gh_stack_dir="/opt/gh-stack-$GH_STACK_VERSION/gh-stack"
if [ ! -x "$gh_stack_dir/gh-stack" ]; then
  GOBIN="$gh_stack_dir" go install "github.com/github/gh-stack@$GH_STACK_VERSION"
fi
if [ "$(readlink -f "${XDG_DATA_HOME:-$HOME/.local/share}/gh/extensions/gh-stack")" != "$gh_stack_dir" ]; then
  rm -rf "${XDG_DATA_HOME:-$HOME/.local/share}/gh/extensions/gh-stack"
  (cd "$gh_stack_dir" && gh extension install .)
fi
