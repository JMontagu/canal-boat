---
name: build
description: Build an adopted spec in a fresh context, as a gh stack of PRs, to every acceptance criterion.
argument-hint: '[spec path]'
disable-model-invocation: true
---

# /build: from adopted spec to PR

This is the second half of the loop, after `/spec`. It starts from a cleared context: everything
it needs is in the spec and the repo.

## 1. Pre-flight check

The spec as adopted is the only brief for this build. Run one command, with the argument if one
is given ($ARGUMENTS), or none:

```
.claude/hooks/preflight.py [spec path]
```

It checks that this is the right spec, as adopted, built from the right base in a fresh session,
and gets onto that base (see `specs/process/build-preflight.md`). **If it fails, show the owner
its message and stop.** Don't work round it or guess.

On success it prints the spec, the adopt commit and the base branch, then the ACs not yet built.
Tell the owner that in one line, with the list. Those ACs are the whole scope.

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
- A new entity, or a new look for one, is a stage of its own that comes first, and the build pauses
  there for the owner's review. Follow `docs/process/look-dev.md`, which also says where the
  approved sheet goes.

## 3. Build

- Read `docs/process/pull-requests.md` for how stacks work here.
- Start from the base found in step 1. On the adoption branch, which is already a stack, the first
  stage is `gh stack add <spec-id>` (or a stage name), so the adoption PR stays the bottom of the
  stack. On `main`, it is `gh stack init <spec-id>`. Each later stage: `gh stack add <branch>`.
- Add the feature as its own unit, through the seams (`Activity`, changes for undo, the build
  queue, `CLEARABLE_KINDS`), not as more code in `Game`. Every tunable number goes in
  `src/core/config.ts`, and changing it live re-syncs the world.
- Tests cite ACs: `"<spec-id> AC-n: ..."`. Commit messages cite them too.
- **Scope:** don't build past the spec, and don't change what it asks for. If it doesn't cover
  something the build needs, stop (see below).

### When to stop

Stop when the spec is missing something, contradicts itself or the game, or can't be met, or when
the same test keeps failing. Don't work round it, and don't weaken the test. Show the owner an
**Amendment Brief**, under 200 words, with no code or logs:

```
Amendment Brief: <spec path>
Hit: <the AC or step, and what that means for the player>
Options:
1. <option>: <trade-off> (recommended)
2. <option>: <trade-off>
route_to: spec | build
invalidates: <which of spec, studio and gameplay need approving again, or none>; the rest stands
Finished PRs that still stand: <PR numbers and their ACs, or none>   (route_to: spec only)
Next: <for route_to: spec, the steps below>
```

- **`route_to: spec`** if what the player experiences has to change. The brief must make sense
  pasted straight into `/spec`. It ends with what the owner does next: merge the finished PRs that
  still stand, with the adoption PR below them; update `main`; then run `/spec` from there with the
  brief, and adopt the changed spec. The next build then starts from those PRs and sees their ACs
  ticked. End the build there.
- **`route_to: build`** if the spec is right and only the implementation is wrong. Once the owner
  has chosen an option, carry on in this session.

## 4. Finish each PR

1. **Scope audit:** go through `git diff main...HEAD` and tie each behaviour change to an AC (or
   to a refactor it needs). Anything you can't tie to an AC is out of scope: take it out, or stop
   with an Amendment Brief if the build needs it. Put the AC-to-change table in the PR
   description.
2. `npm run check` passes.
3. The final `npm run qa:play` runs before the PR commit. Add the changelog line, and a new
   mechanic's screenshot, as `docs/process/releases.md` says.
4. In the spec, tick each AC this PR meets (`- [x]`) and fill in its `(check: ...)` with the test
   that checks it, in this PR, not a later one: the next build goes by the ticks. Leave an AC
   unticked until all of its check has been done.
5. Open or update the PR as `docs/process/pull-requests.md` says. Its description links the spec,
   lists its ACs with their checks, shows the screenshot, and ends with the attribution line.
6. Show the PR in the Browser pane:
   `~/.config/iterm2/it2 session set-var --peer-name Browser user.browserURL '<PR URL>'`.

The owner merges. Never merge. Once every AC passes, the last PR sets the spec to
`status: built` and updates its Index row.
