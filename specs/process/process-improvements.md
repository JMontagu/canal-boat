---
id: process-improvements
title: Repair and slim the spec-and-build loop
status: built
owner:
updated: 2026-12-27
code:
  [
    .claude/hooks/adopt.py,
    .claude/hooks/preflight.py,
    .claude/hooks/specfile.py,
    .claude/hooks/spec-guard.py,
    .claude/skills/spec/SKILL.md,
    .claude/skills/build/SKILL.md,
    specs/_template.md,
    AGENTS.md,
    TODO.md,
    docs/process/,
  ]
tests:
  [
    tests/tooling/adopt.test.ts,
    tests/tooling/adoptStops.test.ts,
    tests/tooling/preflight.test.ts,
    tests/tooling/specGuard.test.ts,
  ]
---

# Repair and slim the spec-and-build loop

## Goal

The owner can change their mind about an adopted spec, and adopt a spec more than once, without
the loop getting stuck. Every session starts with less to read, and a build that has to stop says
why briefly and says where to go next. The aims, in order: build correctly, then spend fewer
tokens.

This is the first of several process specs. The larger ideas (`/plan`, `/build` on Sonnet, a
critic, a frame-rate benchmark) are under Later specs, with what is already known about each.

## Behaviour

### Adopting a spec again

Built (AC-1 to AC-4). Before this, a spec that had changed since its adoption could get stuck: the
pre-flight check said to adopt it again, and `adopt.py` then failed.

- **While the adoption PR is open,** adopting again adds a new `Adopt spec: <id>` commit to that
  same branch and PR, and rewrites the PR's description to match. If other PRs are stacked on it,
  the script says that they need rebasing onto it; it does not rebase them itself.
- **Once it has merged,** adopting again starts a new branch from `main`: `adopt-<id>`, or
  `adopt-<id>-2`, `-3` and so on if that name is taken. Old branches are left alone.
- **If it was closed without merging,** the same: a new branch from `main`.
- **Pre-flight finds the right one.** Given only a spec path, it uses the spec's newest adoption
  branch, not just `adopt-<id>`. If that one was closed without merging, it still stops
  ([build-preflight](build-preflight.md) AC-3).
- **Any stop before the commit leaves things as they were:** the same branch, the same uncommitted
  edits, no stash left behind, and one message saying what to do.

### A spec with no readable criteria

Built (AC-5). Before this, acceptance criteria written in another format were adopted without a
word, and pre-flight then said "Every AC is already ticked", as if there were nothing to build.

- `adopt.py` refuses a spec in which it finds no criteria of the form `- [ ] AC-1: ...`, and shows
  that form.
- Pre-flight stops on such a spec too, and no longer mistakes "none found" for "all ticked".

### A lighter `AGENTS.md`

`AGENTS.md` is about 15 KB and is loaded in every session. Its TODO list is the largest section.

- The TODO list moves to `TODO.md`, unchanged. What pointed at it points there.
- The step-by-step detail for look-dev, pull requests and releases moves to `docs/process/`, one
  file each. It goes there, not into the skills, because pull requests are also made outside
  `/build`, and `AGENTS.md` is for every agent, not only Claude.
- `AGENTS.md` keeps the rules every session needs, and one line for each file saying when to read
  it. The skills link to the same files and don't repeat them.
- No rule is lost or reworded into something different.

### `/spec`

- A session is for one spec only, and the skill says so.
- The code audit runs on **Sonnet**. It is given a short list of the spec's riskiest assumptions.
  Its findings are questions to check: if one looks doubtful, it is asked again on Opus.
- The audit's report gains a fifth part, **Performance risks:** how many of a new thing a typical
  map has and what each costs to draw; work done every frame rather than on change, and whether it
  grows with the map; and anything likely to slow QA's software renderer.
- The template shows the exact form of a criterion. It has a place for the expected count of a new
  entity and how it thins out or simplifies at a distance, and it warns that a new entity, or a new
  look for one, pauses the build for a studio review.

### When `/build` has to stop

`/build` stops when the spec is missing something, contradicts itself or the game, or can't be met,
or when the same test keeps failing. It then shows the owner an **Amendment Brief**, in under 200
words with no code or logs:

- the criterion or step it hit, and what that means for the player;
- two or three options, with their trade-offs and one recommended;
- `route_to: spec` if what the player experiences has to change, or `route_to: build` if the spec is
  right and only the implementation is wrong;
- `invalidates:` which of spec, studio and gameplay have to be approved again. The rest stands.

For `route_to: spec`, the brief can be pasted straight into `/spec`. It also lists the finished
stages' PRs that still stand. The owner merges those, with the adoption below them, before adopting
the changed spec, so the next build starts from them and sees their criteria ticked. The brief ends
by saying to do that, then to update `main` and run `/spec` from there.

For `route_to: build`, the build carries on in the same session once the owner has chosen an option.

So that the ticks can be relied on, `/build` ticks each criterion, and fills in its check, in the
PR that meets it. The brief replaces the skill's present advice to change the spec and carry on.

### Studio sheets

The approved contact sheet is committed as `docs/studio/<id>.jpg` in the studio's PR, committed
again after each new approval, and shown in the PR's description. The look-dev file in
`docs/process/` is the only place this rule is written.

## Acceptance criteria

- [x] AC-1: With the adoption PR open, adopting an edited spec adds an `Adopt spec:` commit to the
      same branch and updates that PR, and `/build` then accepts the spec. (check: `tests/tooling/adopt.test.ts`: "process-improvements AC-1: with the PR open, new text joins it")
- [x] AC-2: With the adoption PR merged or closed and its branch still on GitHub, adopting again
      makes a new, numbered branch from `main` and leaves the old one alone. (check: `tests/tooling/adopt.test.ts`: "process-improvements AC-2: once merged, ..." and "... once closed unmerged, ...")
- [x] AC-3: Given only a spec path, pre-flight builds on the spec's newest adoption branch if its PR
      is open, and on `main` if it has merged. (check: `tests/tooling/preflight.test.ts`: "process-improvements AC-3: given only a path, ..." and "... with the newest adoption PR merged, ...")
- [x] AC-4: Whenever `adopt.py` stops before its commit, the branch, the uncommitted edits and the
      stash list are as they were. (check: `tests/tooling/adoptStops.test.ts`: "process-improvements AC-4: a stop before the commit leaves everything as it was")
- [x] AC-5: `adopt.py` and pre-flight both stop on a spec with no readable criteria, and show the
      form to use. (check: `tests/tooling/adoptStops.test.ts` and `tests/tooling/preflight.test.ts`: "process-improvements AC-5: ...")
- [x] AC-6: `spec-guard.py` has dry-run tests for what it allows, denies and asks about, for the
      session itself and for the audit's sub-agent. (check: `tests/tooling/specGuard.test.ts`)
- [x] AC-7: The new tests need no network and run in `npm run check`. (check: `npm run check` runs them, in scratch repos with a stand-in `gh`)
- [x] AC-8: `AGENTS.md` is under 10 KB (10,000 bytes), and every rule taken out of it is in `TODO.md` or
      `docs/process/`. (check: manual, comparing the text before and after: 9,701 bytes, and every
      line taken out is in one of the new files)
- [x] AC-9: Nothing in the repo still points to a section that has moved. (check: manual, a search
      for `AGENTS.md`: what is left points to sections still there)
- [x] AC-10: The `/spec` skill runs the audit on Sonnet with the list of risky assumptions, the
      Performance risks part and the step up to Opus, and says one spec to a session. (check: manual,
      reading the skill, and the session logs of two real `/spec` runs on 2026-12-27: pounds, whose
      audit stepped up to Opus to recheck two findings, and the loading screen)
- [x] AC-11: The template has the criterion form, the count-and-distance slot and the studio-pause
      warning. (check: manual, reading `specs/_template.md`)
- [x] AC-12: The `/build` skill says when to stop, and gives the Amendment Brief's form, including
      the finished PRs to merge before adopting again. It says to tick each criterion in the PR that
      meets it, and no longer says to change the spec and carry on. (check: manual, reading the
      skill)
- [x] AC-13: The studio sheet rule is written once, and `AGENTS.md` and the `/build` skill point to
      it. (check: manual, a search for `docs/studio`: the rule is only in
      `docs/process/look-dev.md`)

## Tuning

None: this changes no game settings, so nothing goes in `src/core/config.ts`.

## Out of scope

- Everything under Later specs.
- Resuming a half-finished build in a new session. Known limit: once stages with ticked criteria
  have merged, pre-flight sees the spec as changed and asks for it to be adopted again.
- Rebasing the PRs stacked on an amended adoption: see `docs/process/pull-requests.md`.
- Moving the sheets already in `docs/look-book/studio/`.

## Later specs

In the order suggested. Each becomes its own spec through `/spec`; the notes are what is known so
far, not decisions.

1. **Replay the grass build on Sonnet**, from a plan written by hand, to learn whether Sonnet can
   build from a plan. It comes first because `/plan` mostly pays off if it can: an Opus `/build`
   would still read the code itself.
   - Start from the grass adoption (`88f45ed`) and compare with what merged in #36 to #38, not with
     today's `main`, where the grass has been repainted.
   - That commit is older than the pre-flight check, so today's tooling has to be added to it, and
     the original solution kept out of the session's reach.
   - Compare the criteria met, `npm run check`, scope, and how often it stopped to ask.
2. **`/plan`, `validate-plan` and the three-step hand-off**, if the replay passes.
   - Only for work with several stages or a studio review. #51's PR opened 8 minutes after its
     adoption's, and needed no plan.
   - Pre-flight has to build on the plan's branch, not the adoption's; `handoff.sh` has to read the
     next step from the marker; and `/plan` must not be refused as a stale session.
   - `validate-plan` covers only the criteria this build adds, and knows that a later stage may
     change a file an earlier stage creates.
   - A spec is built more than once, so a plan goes stale: the last PR deletes it.
   - A skill's `model:` lasts for one turn, so a `/build` that stops for an answer goes back to the
     session's model. The switch to Sonnet needs another way, such as `/model`.
3. **A read-only critic** that reviews the studio sheet and the final diff against the spec. It flags
   removed or weakened tests, each to be tied to a criterion, rather than blocking them: #51 rightly
   removed tests along with the bridges. `/build` must still be able to edit specs, to tick criteria
   and fill in their checks.
4. **A frame-time benchmark**, with one threshold and the reason for it. QA records no frame rate
   today, and [look-and-feel](../systems/look-and-feel.md) decided against judging one on the
   software renderer. The owner needs a way to accept a slowdown.
5. **A lookbook for specs with a new look.** `/spec` can only write in `specs/`, so it is either
   words only, or a PR of its own after the adoption, as #62 was.

## Decisions

- 2026-12-25: Rewritten from the first draft (PR #41) and a revision of it, after trying both
  against the hooks in a scratch repo. This spec keeps the repairs and the cheap improvements; the
  rest became Later specs.
- 2026-12-25: The pre-flight script and its fresh-session check, proposed in the first draft, are
  already built ([build-preflight](build-preflight.md)). The one change here is which adoption
  branch it finds (AC-3) and that it stops when there are no criteria (AC-5).
- 2026-12-26: Any edit to an adopted spec, even formatting, means adopting it again. No exception,
  since AC-1 and AC-2 make that cheap.
- 2026-12-26 (code audit): The limit for `AGENTS.md` is 10 KB, not 9 KB. Taking the four sections
  out leaves 8.7 KB, and the rest is for the pointer lines and the rules every session needs. The
  architecture and spec rules stay, as building correctly comes before spending fewer tokens.
- 2026-12-26: When a build goes back to `/spec`, its finished stages that still stand are merged
  before the spec is adopted again, so they are not built twice.
- 2026-12-26 (skills audit, approved by the owner): When `/build` stops, unfinished work is
  committed on its own branch. If there are no finished PRs to merge and the adoption PR is still
  open, `/spec` runs from the adoption branch, not `main`. "Keeps failing" means three attempts.
  The audit's report opens with a verdict on each risky assumption.
- 2026-12-27: Once [audit-findings](audit-findings.md) is built, the audit is done by an agent that
  can write its findings file, and only that. Every other sub-agent stays read-only (AC-6).
- 2026-12-28: Pull requests and stacks are made with `.claude/hooks/pulls.py` over GitHub's REST
  API, locally and in the cloud, because cloud sessions refuse GraphQL, which `gh pr` and
  `gh stack submit` and `sync` use.
- 2026-12-29: A hook (`.claude/hooks/big-read.py`) refuses a whole read of a code file over 400
  lines, and `.ignore` keeps files with very long lines out of searches, because agents kept filling
  their context and a rule in a prompt is not enough.

## Open questions

-
