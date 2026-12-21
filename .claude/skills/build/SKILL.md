---
name: build
description: Build an adopted spec in a fresh context, as a gh stack of PRs, to every acceptance criterion.
argument-hint: '[spec path]'
disable-model-invocation: true
---

# /build: from adopted spec to PR

This is the second half of the loop, after `/spec`. It starts from a cleared context: everything
it needs is in the spec and the repo.

## 1. Find the spec

- If an argument is given, it is the spec: $ARGUMENTS
- Otherwise, use the first line of `.claude/state/pending-build`.
- Otherwise, use the spec in `specs/` with `status: adopted` whose last commit is the newest:
  `git log -1 --format=%ct -- <file>`.
- Then delete the marker: `rm -f .claude/state/pending-build`.
- Tell the owner in one line which spec is being built and which ACs are not built yet. If the
  spec is not `adopted`, stop and suggest `/spec`.

## 2. Plan

- Read `AGENTS.md` (the layout, design principles, architecture seams and conventions), the spec,
  and the code it names.
- Split the work into stages. Each stage is one `gh stack` layer and one PR, with its own tests.
  A refactor that has to come first gets its own layer, with a fingerprint check
  (`FINGERPRINT_OUT=<file> npm run fingerprint`, before and after, then `cmp`).
- A new entity, or a new look for one, goes through the look-dev studio first. Build its studio
  subject, run `STUDIO=<id> npm run studio:sheet`, and show the owner `studio-out/<id>.jpg`.
  Don't wire it into the world until the owner is happy with it.

## 3. Build

- Start from an up-to-date `main`: `git switch main && git pull --ff-only`, then
  `gh stack init <spec-id>` (or a stage name). Each later stage: `gh stack add <branch>`.
- Add the feature as its own unit, through the seams (`Activity`, changes for undo, the build
  queue, `CLEARABLE_KINDS`), not as more code in `Game`. Every tunable number goes in
  `src/core/config.ts`, and changing it live re-syncs the world.
- Tests cite ACs: `"<spec-id> AC-n: ..."`. Commit messages cite them too.
- **Scope:** if something comes up that the spec doesn't cover, stop and ask the owner. Change the
  spec only as they decide, then carry on. Don't build past the spec.

## 4. Finish each PR

1. `npm run check` passes.
2. The final `npm run qa:play` runs before the PR commit. A new mechanic's screenshot goes in
   `docs/changelog/`, with a line under `## Unreleased` in `CHANGELOG.md` that shows it.
3. In the spec, fill in each AC's `(check: ...)` with the test that checks it.
4. `gh stack submit`. The PR description links the spec, lists its ACs with their checks, shows
   the screenshot from `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/changelog/<file>`,
   and ends with the attribution line.
5. Show the PR in the Browser pane:
   `~/.config/iterm2/it2 session set-var --peer-name Browser user.browserURL '<PR URL>'`.

The owner merges. Never merge. Once every AC passes, the last PR sets the spec to
`status: built` and updates its Index row.
