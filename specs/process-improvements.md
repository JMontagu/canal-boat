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

## 1. Code audit in `/spec`: keep it, but scale it to the change

- Skip it, or run it at "quick" thoroughness, for small changes inside one system whose spec
  already lists its code. Run it at "medium" for a new entity or anything that crosses systems.
- Give it a short list of the spec's risky assumptions, so it reads less.
- Run it on **Sonnet**; use Haiku for "quick" audits. Treat its findings as questions to check,
  and go to Opus if one looks doubtful.
- **Add a fifth part to its report, "Performance risks":**
  - how many of the new entity a typical map will have, and what each costs in vertices or draw
    calls;
  - work done every frame rather than only on change, and whether it grows with map size;
  - anything that will slow the QA's software renderer, which is where QA step timeouts come
    from.
- Back it with a budget: settle the "Performance budgets" item in the `AGENTS.md` TODO, for
  example a maximum drop in the QA playthrough's frame rate compared with `main`.
- Add a slot to `specs/_template.md` for the expected count and any plan for thinning or simpler
  shapes at a distance.

## 2. A new `/plan` step between `/spec` and `/build`

- Runs on **Opus**, and takes over the detailed code reading from the `/spec` audit, which
  becomes a light check for conflicts and performance risks only.
- Writes a plan file, for example `specs/plans/<id>.md`, committed with the adoption PR. It lists:
  - the stages, one PR each;
  - the files to touch and the code to reuse in each stage;
  - which test proves each acceptance criterion;
  - any refactors and their fingerprint checks;
  - a pause for the studio review, for a new entity;
  - the performance risks and their budget.
- Needs its own hand-off marker and `/clear`.

## 3. Models for each step

- `/spec`: **Opus**.
- `/plan`: **Opus**.
- `/build`: **Sonnet**, with stopping rules. It stops and hands back when something isn't in the
  plan, a test keeps failing, a performance budget is missed, or a plan step turns out to be
  wrong. Then switch to Opus or go back to `/plan`.
- Each skill names its model, or tells the owner to set it with `/model` first.

## 4. Make the fresh-context check strict

- `/build` should refuse or warn when it isn't starting in a fresh session, even when it's run by
  hand with a spec path and no hand-off marker.

## 5. Smaller fixes

- The spec skill should say that a `/spec` session is for one spec only.
- The spec template should warn that a new entity pauses the build for a studio review.
- Add a dry-run test for `adopt.py` and `spec-guard.py`, using a scratch repo with a stand-in
  `gh`.

## 6. Studio images in the PR

- The studio stage's PR commits the approved contact sheet to `docs/studio/<id>.jpg`,
  re-committed after each approval.
- Its description shows the sheet from
  `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/studio/<id>.jpg`.
- Write this rule into `.claude/skills/build/SKILL.md`, in step 2's look-dev bullet and step 4's
  PR checklist, and into step 4 of the look-dev section of `AGENTS.md`.
- The grass sheet was added after the grass stack merged: `docs/studio/grass.jpg`, in #40, and
  shown in #37's description.
