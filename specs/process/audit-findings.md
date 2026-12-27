---
id: audit-findings
title: Keep the code audit's findings
status: adopted
owner:
updated: 2026-12-27
code:
  [
    .claude/skills/spec/SKILL.md,
    .claude/skills/build/SKILL.md,
    .claude/hooks/spec-guard.py,
    .claude/hooks/adopt.py,
    .claude/hooks/preflight.py,
    .claude/agents/,
    AGENTS.md,
    specs/README.md,
  ]
tests:
  [tests/tooling/specGuard.test.ts, tests/tooling/adopt.test.ts, tests/tooling/preflight.test.ts]
---

# Keep the code audit's findings

## Goal

What the `/spec` code audit learns about the code is written down once and used again: by the next
audit of the same spec, and by the build. Later audits and builds start from what is known, so they
spend fewer tokens finding it again. As in [process-improvements](process-improvements.md),
building correctly comes first: old findings must never be mistaken for current facts.

The purpose behind this is that an agent in the cloud, with a fresh checkout and no memory of
earlier sessions, can pick up a build step and work solely from what is in the stack's PRs.

## Behaviour

### The findings file

- Each spec has at most one findings file, `specs/audits/<id>.md`. It is a working paper, not a
  spec: it has no status, and is not in the Index.
- It opens with the spec's path, the date, and the commit the code was audited at.
- Then come the audit's verdicts and its five parts, with `path:line` references, and a **Code
  map**: every file the findings rest on, with a line on what each does and a fingerprint of its
  contents.
- A finding is out of date if a file it rests on no longer matches its fingerprint, or is gone. A
  fingerprint is renewed only once the findings about that file have been checked against it. This
  goes by the contents, not by commits, so it still holds after a rebase, a merge or a squash.
- It has no word limit. It holds whatever would save the next reader from exploring again, and
  refers to code rather than copying it.
- It holds the findings as they stand after any follow-up or recheck on Opus. A finding that proved
  wrong is corrected, not left beside its correction.
- Build notes, which don't belong in the spec, go here.
- Once a build starts it also has a **Stages** part: each planned stage, the criteria it covers,
  whether it is finished, and what the next stage needs to know, such as choices made and the
  owner's answers.
- It stands on its own. Nothing the next step needs is left only in a conversation, in
  `.claude/state` or on the owner's machine.

### Its life

- The first audit of a spec creates it, and each later audit brings it up to date.
- Adopting commits it with the spec, in the same commit and PR. If the adoption branch already has
  an older one, the newer replaces it.
- Each stage of the build updates it in that stage's own PR, so at every level of the stack it
  describes the code at that level. The adoption's copy below is left alone, so the stack doesn't
  have to be rebased.
- It stays if a build stops and goes back to `/spec`, whose audit is then a small update.
- The build's final PR, the one that finishes its last stage, deletes it, even if some manual
  criteria are still waiting to be checked. A later change to that spec starts with a full audit,
  since the build has changed the code.

### In `/spec`

- The auditing agent writes the findings file itself. It returns only a summary to the session, of
  at most about 400 words: the verdicts, and the findings that could change the spec.
- When a findings file already exists, the audit is an **update**. It checks the new or changed
  parts of the spec, and any finding that is out of date. It carries the rest over, including what
  the finished build stages recorded.
- To learn what has changed in the spec, the agent is told by the session if the last audit was in
  the same session. Otherwise it compares the spec with the text adopted alongside the findings
  file. If neither is possible, it checks the whole spec against the findings.
- If the idea is an Amendment Brief, the session gives it to the auditor, which records what the
  build learned.
- The audit starts from scratch only if there is no file, if it can't be read, or if the owner asks
  for a full audit. A change to the spec is never a reason by itself.
- The auditor is an agent of its own, defined in the repo, because the built-in Explore agent can't
  write files. It has only the tools it needs: reading, searching, writing, and shell commands from
  a list of read-only ones. While `/spec` runs it can write in `specs/audits/` and nowhere else.
- A recheck on Opus still uses a read-only Explore agent, and the auditor corrects the file.

### In `/build`

- When pre-flight succeeds and the spec has a findings file, it prints one more line: the file's
  path, and which files in its code map no longer match.
- `/build` reads the file before it explores the code, and explores only what the file doesn't
  cover. Findings are leads: it opens the code it is about to change, and rechecks findings about
  files that have changed.
- **It keeps the file current.** When a stage finds a conflict, proves a finding wrong, or changes
  code that the file describes, it corrects those entries before its PR is opened. It edits only
  what is affected: there is no new audit. A conflict is recorded with how it was settled.
- **Later stages rely on it.** Each stage starts from the file as the stage below left it, and
  doesn't explore again what it covers.
- **If the build stops with an Amendment Brief** that goes back to `/spec`, it also posts the brief
  as a comment on the stack's top finished PR, or on the adoption PR if no stage is finished. It
  doesn't change the branches of finished PRs, so nothing has to be rebased.
- If the findings disagree with the spec, the spec wins.
- With no findings file, or one that can't be read, `/build` still runs: it explores the code as it
  does today, and starts a file with the Stages part and what it learns.

## Acceptance criteria

- [ ] AC-1: The `/spec` skill has the auditing agent write the findings file, with the header, the
      verdicts, the five parts and the code map, and return only a summary. (check: manual, reading
      the skill, and the file left by a real `/spec` run)
- [ ] AC-2: With a findings file present, the `/spec` skill asks for an update, not a full audit,
      and says when to start from scratch. (check: manual, reading the skill, and the log of a real
      `/spec` run with two audits)
- [x] AC-3: While `/spec` runs, the guard lets the auditing agent write in `specs/audits/`, and
      refuses its writes anywhere else and any shell command not on its read-only list. Every other
      sub-agent's writes are still refused. (check: `tests/tooling/specGuard.test.ts`)
- [x] AC-4: Adopting a spec commits its findings file with it, replaces an older one already on the
      adoption branch, and works as before when there is none. (check: `tests/tooling/adopt.test.ts`)
- [x] AC-5: On success, pre-flight prints the findings file's path and the files in its code map that
      no longer match, including code that reached `main` between the audit and the adoption, and
      code a rebase brought in. (check: `tests/tooling/preflight.test.ts`)
- [x] AC-6: With a findings file that is missing or unreadable, pre-flight still succeeds. (check:
      `tests/tooling/preflight.test.ts`)
- [x] AC-7: The `/build` skill reads the findings before exploring, treats them as leads to check,
      and deletes the file in the PR that finishes the last stage. (check: manual, reading the
      skill)
- [x] AC-8: `specs/README.md` says what `specs/audits/` is, and `AGENTS.md` no longer says that an
      Explore agent does the audit, and stays under 10,000 bytes. (check: manual, reading them)
- [ ] AC-9: The `/build` skill has each stage correct the entries it affects in its own PR, has later
      stages start from the updated file, and posts an Amendment Brief for `/spec` on the stack.
      (check: manual, reading the skill, and the PRs of a real build with two or more stages)
- [ ] AC-10: The `/build` skill writes the Stages part in the first stage's PR and brings it up to
      date in each later one, except the final PR, which deletes the file. (check: manual, reading
      the skill, and the PRs of a real build)

## Tuning

None: this changes no game settings, so nothing goes in `src/core/config.ts`.

## Out of scope

- Resuming a half-finished build partway up its stack, in the cloud or not. This spec only puts
  what such a session needs into the PRs. Until resuming is built, pre-flight still refuses to
  start there ([process-improvements](process-improvements.md)).
- Findings shared between specs: each spec has its own file.
- Removing the findings file of a spec that is adopted and never built.
- Adopting again when only the findings have changed. Known limit: `adopt.py` refuses, as the spec
  is the same, and the owner discards the change.
- Tidying up after a `/spec` that is dropped before adoption. Its findings file stays uncommitted
  beside the draft spec, and pre-flight stops on both, as it does on the draft today.
- `/plan`, still a later spec in [process-improvements](process-improvements.md). It could start
  from the same file.

## Decisions

- 2026-12-27: A new process spec, as [process-improvements](process-improvements.md) is built.
- 2026-12-27: The findings file is committed in `specs/`, and the final build PR removes it.
- 2026-12-27: A repeated audit updates the findings rather than checking everything again.
- 2026-12-27: The findings file has no word limit. The 400 words were there to keep the report
  small in the session that asked for it, so they now apply only to the summary returned there.
- 2026-12-27: The auditing agent writes the file itself, so the full text never passes through the
  `/spec` session.
- 2026-12-27 (code audit): The auditor becomes a named agent in the repo, the only sub-agent that
  can write. This replaces the read-only Explore audit in
  [process-improvements](process-improvements.md).
- 2026-12-27 (code audit): The final PR is the one that finishes the last stage, not the one that
  ticks the last criterion, since manual criteria can stay unticked after the build.
- 2026-12-27: `/build` keeps the findings current in each stage's PR, and later stages and audits
  rely on them, because auditing the whole stack again after a change to the spec is expensive.
- 2026-12-27: The purpose is that a cloud agent can pick up a build step from the stack's PRs alone,
  so the file also records the build's stages and stands on its own. Resuming the build itself is
  left out of this spec.
- 2026-12-27 (code audit): What is out of date is judged by a fingerprint of each file's contents,
  not by commits: a rebase, or `main` moving on before the adoption, would hide changes.
- 2026-12-27 (code audit): When a build stops for `/spec`, its brief goes on the stack as a comment
  and the next audit records it. Adding a commit to a finished PR would force a rebase, or be lost
  if that PR had merged.

## Open questions

-
