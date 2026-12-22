---
name: build
description: Build an adopted spec in a fresh context, as a gh stack of PRs, to every acceptance criterion.
argument-hint: '[spec path]'
disable-model-invocation: true
---

# /build: from adopted spec to PR

This is the second half of the loop, after `/spec`. It starts from a cleared context: everything
it needs is in the spec and the repo.

## 1. Find the spec, and check it is the one adopted

The spec as adopted is the only brief for this build. Run these checks first, and if any of them
fails, stop and tell the owner why. Don't guess.

- **Which spec:** if an argument is given, it is the spec: $ARGUMENTS. Otherwise, read
  `.claude/state/pending-build`: line 1 is the spec path, line 2 the adopt commit and line 3 the
  adoption branch (`adopt-<id>`). With no argument and no marker, stop and ask the owner which
  spec to build. Don't pick one yourself.
- **Fresh context:** with a marker, it must contain a line `fresh`, which the SessionStart hook
  adds on `/clear` or at startup. If it is missing, the spec conversation is still in context:
  stop and tell the owner to type `/clear` and then `/build`. Keep the marker.
- **Where the adoption is:** `git fetch origin`, then find the base to build on. If the adoption
  PR (`gh pr view adopt-<id> --json state`) is still open, the base is its branch:
  `git switch adopt-<id> && git pull --ff-only`. If it has merged, or there is no adoption branch,
  the base is `main`: `git switch main && git pull --ff-only`. If it was closed without merging,
  stop and tell the owner.
- **Unchanged since adoption:** on the base, take the adopt SHA from the marker (or, given only a
  path, `git log -1 --format=%H --grep='^Adopt spec:' -- <spec>`). Then
  `git diff --quiet <sha> -- <spec>` must succeed. If the spec has changed since adoption, stop and
  suggest `/spec` to adopt the new text.
- **Adopted:** the spec's front matter must say `status: adopted`.
- Only once all of these pass, delete the marker: `rm -f .claude/state/pending-build`.
- Tell the owner in one line which spec and which adopt commit are being built, and list the ACs
  that aren't built yet. Those ACs are the whole scope.

**What drives the build:** the spec's Behaviour, ACs, Tuning, Out of scope and Decisions. Where
they disagree with anything else, the spec wins. That includes notes in memory, other specs and
what the code does now. `AGENTS.md` decides _how_ to build (layout, seams, conventions, QA), not
_what_. Memory notes are background only.

## 2. Plan

- Read the spec and the code it names. `AGENTS.md` (layout, design principles, seams,
  conventions) is already in context through `CLAUDE.md`, so don't read it again.
- Split the work into stages. Each stage is one `gh stack` layer and one PR, with its own tests.
  A refactor that has to come first gets its own layer, with a fingerprint check
  (`FINGERPRINT_OUT=<file> npm run fingerprint`, before and after, then `cmp`).
- A new entity, or a new look for one, goes through the look-dev studio first. Build its studio
  subject, run `STUDIO=<id> npm run studio:sheet`, and show the owner `studio-out/<id>.jpg`.
  Don't wire it into the world until the owner is happy with it.

## 3. Build

- Start from the base found in step 1. On the adoption branch, which is already a stack, the first
  stage is `gh stack add <spec-id>` (or a stage name), so the adoption PR stays the bottom of the
  stack. On `main`, it is `gh stack init <spec-id>`. Each later stage: `gh stack add <branch>`.
- Add the feature as its own unit, through the seams (`Activity`, changes for undo, the build
  queue, `CLEARABLE_KINDS`), not as more code in `Game`. Every tunable number goes in
  `src/core/config.ts`, and changing it live re-syncs the world.
- Tests cite ACs: `"<spec-id> AC-n: ..."`. Commit messages cite them too.
- **Scope:** if something comes up that the spec doesn't cover, stop and ask the owner. Change the
  spec only as they decide, then carry on. Don't build past the spec.

## 4. Finish each PR

1. **Scope audit:** go through `git diff main...HEAD` and tie each behaviour change to an AC (or
   to a refactor it needs). Anything you can't tie to an AC is out of scope: take it out, or ask
   the owner whether it goes back through `/spec`. Put the AC-to-change table in the PR
   description.
2. `npm run check` passes.
3. The final `npm run qa:play` runs before the PR commit. A new mechanic's screenshot goes in
   `docs/changelog/`, with a line under `## Unreleased` in `CHANGELOG.md` that shows it.
4. In the spec, fill in each AC's `(check: ...)` with the test that checks it.
5. `gh stack submit --auto --open` (without `--open` the PRs are drafts), then
   `gh pr edit <n> --body-file <file>`. The PR description links the spec, lists its ACs with
   their checks, shows the screenshot from
   `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/changelog/<file>`, and
   ends with the attribution line.
6. Show the PR in the Browser pane:
   `~/.config/iterm2/it2 session set-var --peer-name Browser user.browserURL '<PR URL>'`.

The owner merges. Never merge. Once every AC passes, the last PR sets the spec to
`status: built` and updates its Index row.
