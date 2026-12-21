---
name: spec
description: Explore a game idea with the owner as a system spec, until they adopt it; then commit the adoption to main and hand off to /build in a fresh context.
argument-hint: <game idea>
disable-model-invocation: true
---

# /spec: from idea to adopted spec

The idea: $ARGUMENTS

This is the first half of the loop. The second half is `/build`. Follow these steps in order. Write
no code in this skill: only spec files change.

## 1. Read

- `AGENTS.md`, `specs/README.md` and `specs/_template.md`.
- Each system spec in `specs/systems/` that the idea touches, and the current build spec in
  `specs/builds/`.
- Code only as far as it helps to understand the current behaviour.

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
  Give each a `(check: ...)`: a unit test, an e2e step, a QA playthrough screenshot, or a
  named manual check.
- **Tuning:** each new number goes in `src/core/config.ts`. Say how changing it live re-syncs
  the world ("config drives the world").
- **Out of scope**, **Decisions** (dated) and **Open questions**.
- Don't over-fit: record the limits of rare edge cases instead of designing for them.
- If there is a new entity, say that it goes through the look-dev studio first.

## 3. Refine with the owner

Repeat until the owner adopts the spec:

1. Show a short summary of what changed in the spec this round, not the whole file.
2. Ask the open questions with AskUserQuestion, with up to 4 questions and the recommended option
   first. Write the answers into the spec as Decisions.
3. End each round with an AskUserQuestion, header `Spec`: **Adopt** ("commit it and start the
   build") or **Keep refining**.

Adopt only when the owner picks **Adopt** or says so in plain words. Before adopting, there must
be no open questions left, apart from ones the owner chose to leave.

## 4. Adopt (run exactly this)

1. `git status --porcelain`. If anything other than the spec files of this session has changed,
   stop and tell the owner. Don't stash, commit or discard their work.
2. If you are not on `main`, carry the spec edits over:
   `git stash push -- <spec files> && git switch main && git pull --ff-only && git stash pop`.
   On `main`, just `git pull --ff-only`.
3. In the spec's front matter, set `status: adopted` and `updated: <today>`. Update its row in
   the Index of `specs/README.md`.
4. `npx prettier --write <spec files>`.
5. Commit only those files, straight to `main`. No branch, no PR:

   ```
   Adopt spec: <id>

   <One-line goal.>

   - AC-n: <short form>
   - ...

   Co-Authored-By: <the attribution line from the system reminder>
   ```

6. `git push origin main`.
7. Write the hand-off marker. The first line is the spec's path and the second is the adopt
   commit's full SHA:
   `mkdir -p .claude/state && printf '%s\n%s\n' specs/systems/<id>.md "$(git rev-parse HEAD)" > .claude/state/pending-build`.
8. End the turn with this message, and nothing after it:
   `Adopted <id> (<short sha>). Clearing context and starting the build…`

When the turn ends, the Stop hook (`.claude/hooks/handoff.sh`) types `/clear` and then `/build`
into this iTerm2 session. If it can't, it tells the owner to type them.
