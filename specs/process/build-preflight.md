---
id: build-preflight
title: Build pre-flight check
status: built
owner:
updated: 2026-12-23
code:
  [
    .claude/hooks/preflight.py,
    .claude/hooks/specfile.py,
    .claude/hooks/handoff.sh,
    .claude/settings.json,
    .claude/skills/build/SKILL.md,
  ]
tests: [tests/tooling/preflight.test.ts]
---

# Build pre-flight check

## Goal

Before `/build` writes any code, one command checks that it is building the right spec, as
adopted, from the right branch and in a fresh context, and either gets it ready or stops with
one clear reason. The owner can trust that a build never starts from a stale spec, the wrong
base or a leftover conversation, and each build spends fewer tokens getting started.

From the first draft of [process-improvements](process-improvements.md).

## Behaviour

Seen from the owner's side of `/build`:

- `/build` step 1 is one command, `.claude/hooks/preflight.py [spec path]`. The skill no longer
  lists the checks; it runs the command, and if it fails, shows its message and stops.
- **Which spec:** the argument if given; otherwise the hand-off marker
  (`.claude/state/pending-build`: spec path, adopt commit, adoption branch). With neither, it
  stops and asks the owner which spec to build.
- **Fresh context:** the build must be the first thing asked in a session that has just started
  or been cleared. This holds whether `/build` came from the hand-off or was typed by hand with a
  spec path. Otherwise it stops and tells the owner to type `/clear` and then `/build`. The
  session is marked fresh whether or not a hand-off marker exists, and any prompt, typed or a
  slash command, other than `/build` ends it.
- **Clean working tree:** with uncommitted changes, it stops before switching branch.
- **Base branch:** after fetching, if the adoption PR is open, the base is its branch, brought up
  to date. If it has merged, or there is no adoption branch, the base is `main`, brought up to
  date. If it was closed without merging, it stops. A spec adopted more than once has numbered
  branches (`adopt-<id>-2`, ...); given only a path, the newest one counts.
- **Unchanged since adoption:** the spec on the base must match the adopt commit (from the
  marker, or given only a path, the last `Adopt spec:` commit that touched it). If it has
  changed, it stops and suggests `/spec` to adopt the new text.
- **Adopted:** the spec must say `status: adopted`, and have acceptance criteria that can be read.
- **On success** it deletes the marker and prints one line naming the spec, the adopt commit and
  the base branch, then the ACs not yet built (those still unticked). Those ACs are the build's
  scope.
- **On failure** it prints one line saying what is wrong and what to do, exits non-zero, and
  leaves the marker, the branch and the working tree as they were.

## Acceptance criteria

- [x] AC-1: With a marker, a fresh session and the adoption PR open, it switches to the
      up-to-date adoption branch, deletes the marker, prints the spec, adopt commit and base, and
      lists the unticked ACs. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-1: with the adoption PR open, builds on the up-to-date adoption branch")
- [x] AC-2: With the adoption PR merged, or no adoption branch, the base is the up-to-date
      `main`. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-2: with the adoption PR merged, ..." and "... with no adoption branch, ...")
- [x] AC-3: With the adoption PR closed without merging, it stops. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-3, AC-11: with the adoption PR closed unmerged, it stops")
- [x] AC-4: If the spec has changed since its adopt commit, it stops and suggests `/spec`.
      (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-4, AC-11: a spec changed since adoption stops and suggests /spec")
- [x] AC-5: If the spec's status is not `adopted`, it stops. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-5, AC-11: a spec whose status is not adopted stops")
- [x] AC-6: Given only a spec path, it finds the adopt commit from the last `Adopt spec:` commit
      that touched the spec. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-6: given only a spec path, it finds the last Adopt spec: commit")
- [x] AC-7: With no argument and no marker, it stops and asks which spec to build. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-7, AC-11: with no argument and no marker, it asks which spec")
- [x] AC-8: In a session that is not fresh, it stops and says to type `/clear` then `/build`,
      with or without a marker. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-8, AC-11: a session that is not fresh stops, marker or not")
- [x] AC-9: A session counts as fresh only from its start or a `/clear` until the first prompt
      that is not `/build`. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-9: fresh from session start or /clear until a prompt that is not /build")
- [x] AC-10: With uncommitted changes, it stops before switching branch. (check: `tests/tooling/preflight.test.ts`: "build-preflight AC-10, AC-11: uncommitted changes stop it before switching branch")
- [x] AC-11: Every stop prints one line with the reason and what to do, exits non-zero, and
      leaves the marker, branch and working tree unchanged. (check: `tests/tooling/preflight.test.ts`: each stop goes through `expectStop`; "build-preflight AC-11: a stop after switching branch switches back")
- [x] AC-12: The build skill's step 1 is this one command and its failure rule, and no longer
      lists the checks. (check: manual, reading `.claude/skills/build/SKILL.md`: step 1 is the one command)
- [x] AC-13: The dry-run tests use a scratch git repo with a stand-in `gh`, need no network, and
      run in `npm run check`. (check: `npm run check` runs `tests/tooling/preflight.test.ts` (scratch repo, stand-in `gh`))

## Tuning

None: this changes no game settings, so nothing goes in `src/core/config.ts`.

## Out of scope

- The rest of process-improvements: `/plan`, `validate-plan`, the three-step hand-off, models
  for each step, the frame-rate budget.
- Dry-run tests for `adopt.py` and `spec-guard.py`.
- Anything after step 1 of `/build`.

## Decisions

- 2026-12-23: Written in Python, like `adopt.py`.
- 2026-12-23: With uncommitted changes it stops rather than carrying them across branches.
- 2026-12-23: Process specs live in `specs/process/`, with their own Index section, keeping
  `specs/systems/` for game systems.
- 2026-12-23: Freshness is a flag set when a session starts or is cleared, and cleared by the
  first prompt that is not `/build`. It replaces the marker's `fresh` line, and is checked with
  or without a marker.
- 2026-12-23: The command lists the unbuilt ACs, so `/build` has its scope without a separate
  step.
- 2026-12-23 (code audit): The dry-run tests are Vitest tests that run the script with
  `python3`, so they run in `npm run check` and in CI without a second test runner. Resuming or
  compacting a session does not make it fresh.

- 2026-12-25: It finds a spec's newest adoption branch, and stops on a spec with no readable
  criteria ([process-improvements](process-improvements.md) AC-3, AC-5).

## Open questions

-

Known limit: two Claude sessions open on the same checkout share one freshness flag. This is
rare and accepted.
