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

Explore and refine from the **specs only**. Talk about what the player experiences, not how it is
built. Don't read `src/` in this conversation (a hook enforces this). The code is read only by the audit sub-agent
(step 4), once the owner says the spec is ready and before it is adopted.

## 1. Read

First, turn on the guard, which blocks this conversation from reading code until Adopt
(`.claude/hooks/spec-guard.sh`; the audit sub-agent is let through):
`mkdir -p .claude/state && printf '%s\n' '${CLAUDE_SESSION_ID}' > .claude/state/spec-session`

Then `cat .claude/state/spec-session`. If it still reads `${CLAUDE_SESSION_ID}` rather than an id,
the guard is off: tell the owner in one line and carry on.

- `specs/README.md` and `specs/_template.md`. (`AGENTS.md` is already in context through
  `CLAUDE.md`, so don't read it again.)
- Each system spec in `specs/systems/` that the idea touches, and the current build spec in
  `specs/builds/`.
- No code yet: the specs are the source for this stage.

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
report comes back. Call the Agent tool with `subagent_type: Explore`, thoroughness "medium", and a
self-contained prompt. The prompt gives:

- the spec's path, and that it is the brief;
- where to start: the spec's `code:` and `tests:` lists, and the layout and seams in `AGENTS.md`;
- that the agent is read-only and returns a report of at most about 300 words, with file
  references (`path:line`), in these four parts:

- **Conflicts:** places where the spec assumes something the code doesn't do, or where the code
  does something the spec (or the system spec it changes) doesn't describe. Many system specs
  are still `draft`, so expect some drift.
- **Already there:** behaviour the spec asks for that the code already has, wholly or in part.
- **Seams:** which ones the build will need (`Activity`, changes for undo, the build queue,
  `CLEARABLE_KINDS`, config), and whether `Game` would be tempted to grow.
- **Look-dev:** any new entity, or new look, that has to go through the studio first.

Show the owner the report, trimmed to what matters. If a finding is unclear, ask the same agent a
follow-up with SendMessage. Don't read the code yourself.

Findings that affect the spec go into it, under Behaviour, Decisions, Out of scope, or the
`code:` and `tests:` lists. If one changes what the player experiences, ask the owner with
AskUserQuestion, as a short round of refining. Build notes don't go in the spec: `/build` works
them out again from the spec and the code.

Then ask with AskUserQuestion, header `Spec`: **Adopt** ("commit it and start the build") or
**Keep refining** (back to step 3, then audit again). Adopt only when the owner picks **Adopt**
or says so in plain words.

## 5. Adopt (run exactly this)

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
   `mkdir -p .claude/state && printf '%s\n%s\n' specs/systems/<id>.md "$(git rev-parse HEAD)" > .claude/state/pending-build`,
   and turn off the guard: `rm -f .claude/state/spec-session`.
8. End the turn with this message, and nothing after it:
   `Adopted <id> (<short sha>). Clearing context and starting the build…`

When the turn ends, the Stop hook (`.claude/hooks/handoff.sh`) types `/clear` and then `/build`
into this iTerm2 session. If it can't, it tells the owner to type them.
