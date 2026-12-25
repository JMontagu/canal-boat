---
name: spec
description: Explore a game idea with the owner as a system spec, until they adopt it; then open the adoption as a PR and hand off to /build in a fresh context.
argument-hint: <game idea>
disable-model-invocation: true
---

# /spec: from idea to adopted spec

The idea: $ARGUMENTS

This is the first half of the loop; `/build` is the second. Follow the steps in order.

**One spec to a session.** If the owner brings up a second idea, note it under Out of scope or
suggest a later `/spec` in a new session; don't draft it here.

If the idea is an Amendment Brief from `/build`, the spec it names is the one to change. Settle its
options with the owner first, and leave alone what it says still stands.

Work from the **specs only** and talk about what the player experiences, not how it is built. A
hook (`.claude/hooks/spec-guard.py`) holds this session to that until Adopt: it allows reads of
specs and docs, edits to `specs/` only, a short allowlist of Bash commands, and Explore
sub-agents for the code audit. If it refuses a call, don't try another way round it.

## 1. Read

`specs/README.md`, `specs/_template.md`, the system specs the idea touches and the current build
spec. (`AGENTS.md` is already in context.)

Then decide where the spec goes, and tell the owner in one line:

- **A change to an existing system spec.** This is the default: under "spec first", a behaviour
  change is a change to its system spec.
- **A new system spec**, `specs/systems/<id>.md`, copied from `_template.md`, when the idea is a
  new system. Add it to the Index in `specs/README.md`.

## 2. Draft

Write the draft in place, with `status: draft` in a new spec. An existing spec keeps its status
until it is adopted. Use the template's sections:

- **Goal:** what it is for, and why the player cares. Keep to the design pillars of
  `game-spec-v0.1.md`: relaxed, tactile, readable, no explanations on screen.
- **Behaviour:** what happens, from the player's point of view.
- **Acceptance criteria:** numbered so they carry on from the spec's last AC number (`AC-n`).
  Write each in the template's exact form, `- [ ] AC-1: ... (check: ...)`, or adopting refuses the
  spec. The check is a unit test, an e2e step, a QA playthrough screenshot, or a
  named manual check.
- **Tuning:** each new number goes in `src/core/config.ts`. Say how changing it live re-syncs
  the world ("config drives the world").
- **Out of scope**, **Decisions** (dated) and **Open questions**.
- Don't over-fit: record the limits of rare edge cases instead of designing for them.
- If there is a new entity, say that it goes through the look-dev studio first
  (`docs/process/look-dev.md`), which pauses the build for the owner's review. Give the count
  expected on a typical map, and how it thins out or simplifies at a distance.

## 3. Refine with the owner

Repeat until the owner says the spec is ready:

1. Show a short summary of what changed in the spec this round, not the whole file.
2. Ask the open questions with AskUserQuestion, with up to 4 questions and the recommended option
   first. Write the answers into the spec as Decisions.
3. End each round with an AskUserQuestion, header `Spec`: **Ready: audit the code** ("check it
   against the game before adopting") or **Keep refining**.

The spec is ready when the owner says so and no open questions are left, apart from ones the
owner chose to leave.

## 4. Audit the code against the spec

Hand the audit to a sub-agent, so the code it reads stays out of this conversation and only its
report comes back. Call the Agent tool with `subagent_type: Explore`, `model: sonnet`, thoroughness
"medium", and a self-contained prompt. The prompt gives:

- the spec's path, and that it is the brief;
- a short list of the spec's riskiest assumptions, for the agent to check first: what it takes for
  granted about the game that would change the spec if it were wrong;
- where to start: the spec's `code:` and `tests:` lists, and the layout and seams in `AGENTS.md`;
- that the agent is read-only and returns a report of at most about 300 words, with file
  references (`path:line`), in these five parts:

- **Conflicts:** places where the spec assumes something the code doesn't do, or where the code
  does something the spec (or the system spec it changes) doesn't describe. Many system specs
  are still `draft`, so expect some drift.
- **Already there:** behaviour the spec asks for that the code already has, wholly or in part.
- **Seams:** which ones the build will need (`Activity`, changes for undo, the build queue,
  `CLEARABLE_KINDS`, config), and whether `Game` would be tempted to grow.
- **Look-dev:** any new entity, or new look, that has to go through the studio first.
- **Performance risks:** how many of a new thing a typical map has, and what each costs to draw;
  work done every frame rather than on change, and whether it grows with the map; and anything
  likely to slow QA's software renderer (SwiftShader).

Treat the findings as questions to check, not as facts. If one is unclear, ask the same agent a
follow-up with SendMessage. If one looks doubtful, ask that question again of a new Explore agent
with `model: opus`, and go by its answer. Then show the owner the report, trimmed to what matters.

Findings that affect the spec go into it, under Behaviour, Decisions, Out of scope, or the
`code:` and `tests:` lists. If one changes what the player experiences, ask the owner with
AskUserQuestion, as a short round of refining. Build notes don't go in the spec: `/build` works
them out again from the spec and the code.

Then ask with AskUserQuestion, header `Spec`: **Adopt** ("commit it and start the build") or
**Keep refining** (back to step 3, then audit again). Adopt only when the owner picks **Adopt**
or says so in plain words.

## 5. Adopt

Run this one command. Claude Code asks the owner to approve it before it runs:

```
.claude/hooks/adopt.py <spec path> "<the commit attribution line>" "<the PR attribution line>"
```

Both attribution lines come from the system reminder: the commit's `Co-Authored-By:` line, and the
line that ends pull request descriptions.

It refuses if files outside `specs/` have changed, or if it can't read any acceptance criteria.
Otherwise it carries the spec edits onto the adoption's branch, sets `status: adopted` and the
date, updates the Index row, and commits `Adopt spec: <id>` (with the goal and the new ACs). It
never commits on `main`, whose rules want a pull request and a passing check. The branch depends on
the spec's last adoption:

- **None yet, or its PR has merged or closed:** a new branch from `main`, `adopt-<id>` (then
  `adopt-<id>-2` and so on), made a stack of one, with a new PR.
- **Its PR is still open:** the same branch and PR, with the description rewritten. If other PRs are
  stacked on it, the last line says to run `gh stack sync`.

The owner merges it. Then it leaves the hand-off marker for `/build` and turns the guard off. If it
fails, show the owner its message and stop. A stop before the commit leaves everything as it was;
after it, the commit is safe on its branch and `main` is untouched.

On success, end the turn with its last line plus `Clearing context and starting the build…`, and
nothing after it. The Stop hook (`.claude/hooks/handoff.sh`) then types `/clear` and `/build` into
this iTerm2 session, or tells the owner to type them.
