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
hook holds this session to that until Adopt. If it refuses a call, don't try another way round it.

## 0. Check the model

`/spec` needs **Opus or stronger**. Your system prompt says which model you are. On Opus or Fable, go on without
mentioning it. On Sonnet, Haiku or anything else, do nothing else: tell the owner which model this session is on, ask them to
switch with `/model` (pressing `s` changes it for this session only), and end the turn. Carry on
once they have.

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

- **Goal:** keep to the design pillars of `game-spec-v0.1.md`: relaxed, tactile, readable, no
  explanations on screen.
- **Acceptance criteria:** number them on from the spec's last AC, in the template's exact form, or
  adopting refuses the spec. The check is a unit test, an e2e step, a QA playthrough screenshot, or
  a named manual check.
- **Tuning:** say how changing each new number live re-syncs the world.
- **Decisions** are dated.
- Don't over-fit: record the limits of rare edge cases instead of designing for them.
- A new entity, or a new look for one, goes through the look-dev studio first
  (`docs/process/look-dev.md`). Say so, and fill in the template's count and distance.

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

The audit is done by the `auditor` agent (`.claude/agents/auditor.md`). It writes what it learns to
the spec's findings file, `specs/audits/<id>.md`: a header (the spec, the date, the commit
audited), the verdicts, the five parts below and a code map of the files it rests on. It returns
only a summary. Don't read the file into this session.

First look whether the file exists (Glob). Then call the Agent tool with `subagent_type: auditor`,
thoroughness "medium", and a self-contained prompt. The prompt gives:

- the spec's path, and that it is the brief;
- **whether this is an update or a full audit.** With a findings file, ask for an update, never a
  full audit: a change to the spec is no reason to start again. Ask for a full audit only if there
  is no file, if it can't be read, or if the owner asks for one;
- for an update, what has changed in the spec since the last audit, if that audit was in this
  session. If it wasn't, say so, and the auditor works it out;
- if the idea is an Amendment Brief, the brief, word for word;
- anything this session knows that the build needs but the spec shouldn't hold, as build notes;
- a short list of the spec's riskiest assumptions about the game, to check first;
- where to start: the spec's `code:` and `tests:` lists, and the layout and seams in `AGENTS.md`;
- that the file has a verdict on each risky assumption (holds, wrong or unclear), then these five
  parts, with file references (`path:line`):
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
- that it returns only a summary of at most about 400 words: the verdicts, and the findings that
  could change the spec.

Treat the findings as questions to check, not as facts. If one is unclear, ask the same agent a
follow-up with SendMessage. If one looks doubtful, ask that question again of a read-only agent,
`subagent_type: Explore` with `model: opus`, go by its answer, and send it to the auditor to
correct the file. Then show the owner the summary, trimmed to what matters.

Findings that affect the spec go into it, under Behaviour, Decisions, Out of scope, or the
`code:` and `tests:` lists. If one changes what the player experiences, ask the owner with
AskUserQuestion. Build notes don't go in the spec; they stay in the findings file.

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

It commits the spec, with its findings file, on its adoption branch, opens or updates the PR for the owner to merge, and
hands off to `/build`. If it fails, show the owner its message and stop.

On success, end the turn with its last line plus `Clearing context and starting the build…`, and
nothing after it: a Stop hook takes over from there.
