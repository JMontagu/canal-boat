---
id: process-improvements
title: Changes to the spec-and-build process
status: draft
owner:
updated: 2026-12-23
code: []
tests: []
---

# Changes to the spec-and-build process

Notes from the grass build (nature-and-clearing AC-13 to AC-17), for the owner to review. Nothing
here is in the skills, hooks or `AGENTS.md` yet.

The aims, in order: build correctly, then spend fewer tokens. The changes follow Anthropic's
[skill authoring best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices):
scripts for fixed checks, a plan that is checked before it is carried out, each skill tested on
the models it will run on, and detail loaded only when a step needs it.

## 1. Code audit in `/spec`: a light check only

- With `/plan` (section 2) doing the detailed code reading, the `/spec` audit is always a quick
  check for conflicts and performance risks. The code is then read in depth once, in `/plan`,
  not twice.
- Give it a short list of the spec's risky assumptions, so it reads less.
- Run it on **Sonnet**, passing `model` on the Agent call. Treat its findings as questions to
  check, and go to Opus if one looks doubtful.
- If Haiku is ever used for it, the prompt needs more explicit steps and an exact report format
  first: what works for Opus may need more detail for a smaller model.
- **Add a fifth part to its report, "Performance risks":**
  - how many of the new entity a typical map will have, and what each costs in vertices or draw
    calls;
  - work done every frame rather than only on change, and whether it grows with map size;
  - anything that will slow the QA's software renderer, which is where QA step timeouts come
    from.
- Add a slot to `specs/_template.md` for the expected count and any plan for thinning or simpler
  shapes at a distance.

## 2. A new `/plan` step between `/spec` and `/build`

- Runs on **Opus**, in a fresh context, and does the detailed code reading.
- Writes a plan file, `specs/plans/<id>.md`, committed with the adoption PR. It lists:
  - the stages, one PR each;
  - the files to touch and the code to reuse in each stage;
  - which test proves each acceptance criterion;
  - any refactors and their fingerprint checks;
  - a pause for the studio review, for a new entity;
  - the performance risks and their budget.
- Today `/build` works the code reading out again from the spec; the plan file ends that
  duplication.
- **Check the plan with a script**, `validate-plan`, at the end of `/plan` and at the start of
  `/build`: every AC in the spec maps to a test in the plan, every file named exists, and a
  studio pause is there when the spec adds an entity. Its errors name what is missing. This is
  what makes it safe to hand an Opus plan to a cheaper model.

## 3. Hand-off through three steps

- The marker `.claude/state/pending-build` (renamed if useful) names the next step:
  `next: plan` after adoption, `next: build` after the plan. `handoff.sh` types `/clear` and
  that step's command, so one hook drives spec → plan → build.
- `/plan` updates the marker when its plan passes `validate-plan`.

## 4. Models for each step

- `/spec`: **Opus**. `/plan`: **Opus**. `/build`: **Sonnet**, with stopping rules.
- `/build` stops and hands back when something isn't in the plan, a test keeps failing, a
  performance budget is missed, or a plan step turns out to be wrong. Then switch to Opus or go
  back to `/plan`.
- Each skill sets its model in its frontmatter (`model:`), so it can't be forgotten; check that
  Claude Code supports this while building. Failing that, the skill tells the owner to run
  `/model` first.
- **Test before switching `/build` to Sonnet.** Replay the grass build: `/plan` then `/build` on
  Sonnet, from the grass spec's adoption commit. Compare it with what merged: ACs covered,
  `npm run check` passing, a clean scope audit, and how often it stopped to ask. Switch only if
  it matches; until then `/build` stays on Opus.

## 5. Scripts for fixed checks

- **A pre-flight script for `/build` step 1**, as `adopt.py` is for adoption. It checks the
  marker, the fresh-context line, fetches, finds the base branch, runs `git diff --quiet`
  against the adopt commit and checks `status: adopted`, then prints one line: OK, or why it
  stopped. These checks are the same every run; a script does them the same way each time, and
  only its output costs tokens.
- **The fresh-context check is part of it**, and strict: run by hand with a spec path and no
  marker, it still refuses unless the session is fresh (for example, a session id written by the
  SessionStart hook). A model can't reliably judge whether its own context is fresh.
- **The performance budget is a pass/fail check.** Settle the "Performance budgets" item in the
  `AGENTS.md` TODO as a script: the QA playthrough reports its frame rate against `main` and
  fails past a set drop. The threshold lives in one place, with the reason for its value written
  beside it.
- Add dry-run tests for `adopt.py`, `spec-guard.py`, the pre-flight script and `validate-plan`,
  using a scratch repo with a stand-in `gh`.

## 6. Smaller fixes

- The spec skill should say that a `/spec` session is for one spec only.
- The spec template should warn that a new entity pauses the build for a studio review.

## 7. Studio images in the PR

- The studio stage's PR commits the approved contact sheet to `docs/studio/<id>.jpg`,
  re-committed after each approval.
- Its description shows the sheet from
  `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/studio/<id>.jpg`.
- Write this rule once, in `.claude/skills/build/SKILL.md` (step 2's look-dev bullet and step 4's
  PR checklist). Step 4 of the look-dev section of `AGENTS.md` points to it rather than repeating
  it.
- The grass sheet was added after the grass stack merged: `docs/studio/grass.jpg`, in #40, and
  shown in #37's description.

## 8. Load process detail only when it's needed

- `AGENTS.md` (about 12 KB) is loaded in every session, and in sub-agents too. The step-by-step
  detail of the loop, pull requests, releases and look-dev is needed only while `/spec` or
  `/build` runs.
- Move that detail into the skills, or into reference files beside them that the skill links to
  directly (one level deep). `AGENTS.md` keeps the rules every session needs, and a one-line
  pointer for each process.

## Order of work

1. Scripts and their tests (section 5), and `validate-plan` (section 2).
2. `/plan` and the three-step hand-off (sections 2 and 3).
3. The Sonnet replay of the grass build (section 4). Switch models only if it passes.
4. The rest: the audit (1), smaller fixes (6), studio images (7) and slimming `AGENTS.md` (8).
