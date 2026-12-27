---
name: build
description: Build an adopted spec in a fresh context, as a gh stack of PRs, to every acceptance criterion.
argument-hint: '[spec path]'
disable-model-invocation: true
---

# /build: from adopted spec to PR

## 0. Check the model

`/build` needs **Sonnet or stronger**. Your system prompt says which model you are. On Sonnet, Opus or Fable, go on without
mentioning it. On Haiku or anything weaker, do nothing else: tell the owner which model this session is on, ask them to
switch with `/model` (pressing `s` changes it for this session only), and end the turn. Carry on
once they have.

## 1. Pre-flight check

The spec as adopted is the only brief for this build. Run one command, with the argument if one
is given ($ARGUMENTS), or none:

```
.claude/hooks/preflight.py [spec path]
```

**If it fails, show the owner its message and stop.** Don't work round it or guess.

On success, tell the owner in one line what it is building and from where, with the list of ACs not
yet built. Those ACs are the whole scope. If the spec has a findings file, the last line gives its
path and the files that have changed since its findings about them were checked.

**The spec wins** over anything it disagrees with: memory notes, other specs, and what the code does
now. `AGENTS.md` decides _how_ to build, not _what_.

## 2. Plan

- Read the spec. `AGENTS.md` is already in context.
- **Then read the findings file, `specs/audits/<id>.md`, before exploring any code.** It is what
  the `/spec` audit and earlier stages learned (`.claude/agents/auditor.md` gives its form).
  Explore only what it doesn't cover. Its findings are leads, not facts: open the code you are about
  to change, and recheck the findings about each file pre-flight listed. Where they disagree with
  the spec, the spec wins.
- With no findings file, or one that can't be read, explore the code the spec names, and start the
  file in the first stage's PR with its Stages part, what you learn and a code map.
- Split the work into stages. Each stage is one `gh stack` layer and one PR, with its own tests.
  A refactor that has to come first gets its own layer, with a fingerprint check
  (`FINGERPRINT_OUT=<file> npm run fingerprint`, before and after, then `cmp`).
- Show the stages as a checklist, each with its ACs, and tick them off as you go.
- A new entity, or a new look for one, is a stage of its own that comes first, and the build pauses
  there for the owner's review. Follow `docs/process/look-dev.md`, which also says where the
  approved sheet goes.

## 3. Build

Each stage starts from the findings file as the stage below left it, and doesn't explore again what
it covers.

- Read `docs/process/pull-requests.md`. If the base is the adoption branch, it is already a stack:
  add the first stage to it. On `main`, start a new stack.
- Tests cite ACs: `"<spec-id> AC-n: ..."`. Commit messages cite them too.
- **Scope:** don't build past the spec, and don't change what it asks for. If it doesn't cover
  something the build needs, stop (see below).

### When to stop

Stop when the spec is missing something, contradicts itself or the game, or can't be met, or when
the same test still fails after three attempts to fix it. Don't work round it, and don't weaken
the test. Show the owner an **Amendment Brief**, under 200 words, with no code or logs:

```
Amendment Brief: <spec path>
Hit: <the AC or step, and what that means for the player>
Options:
1. <option>: <trade-off> (recommended)
2. <option>: <trade-off>
route_to: spec | build
invalidates: <which of spec, studio and gameplay need approving again, or none>; the rest stands
Finished PRs that still stand: <PR numbers and their ACs, or none>   (route_to: spec only)
Unfinished work: <its branch, or none>   (route_to: spec only)
Next: <what the owner does, from the steps below>   (route_to: spec only)
```

- **`route_to: spec`** if what the player experiences has to change. The brief must make sense
  pasted straight into `/spec`. First commit any unfinished work on its own stage's branch, without
  opening a PR: uncommitted changes would block adopting and the next build. Post the brief as a
  comment (`gh pr comment <n> --body-file <file>`) on the stack's top finished PR, or on the
  adoption PR if no stage is finished; don't change the branches of finished PRs, so nothing has to
  be rebased. If the comment can't be posted, don't retry around it: say so just above the brief,
  so the owner knows this is the only copy. Keep the findings file. Then
  end the build with the brief. Its last line is what the owner does next:
  - **With finished PRs that still stand:** merge them, with the adoption PR below them; update
    `main`; then run `/spec` from there with the brief, and adopt the changed spec. The next build
    starts from those PRs and sees their ACs ticked.
  - **With none, and the adoption PR still open:** switch to the adoption branch and run `/spec`
    there, as `main` doesn't have the adopted text yet.
  - **With none, and the adoption merged:** update `main` and run `/spec` from there.
- **`route_to: build`** if the spec is right and only the implementation is wrong. Once the owner
  has chosen an option, carry on in this session.

## 4. Finish each PR

1. **Bring the findings file up to date**, in this stage's PR, so that it describes the code at
   this level of the stack. Leave the branches below alone.
   - Correct what this stage affects: a conflict it found (with how it was settled), a finding it
     proved wrong, and anything about code it changed. A wrong finding is corrected in place. There
     is no new audit.
   - Under **Stages**, write each planned stage, the ACs it covers, whether it is finished, and what
     the next stage needs to know: choices made and the owner's answers. The first stage's PR writes
     this part and each later one brings it up to date. Nothing the next step needs is left only in
     this conversation, in `.claude/state` or on this machine.
   - Once the code is final (after `npm run format`), renew the fingerprint of each file whose
     findings you have checked against it (`git hash-object <file>`, first 12 characters), and only
     those. Add new files to the code map and drop files that are gone.
   - **In the final PR, the one that finishes the last stage, delete the file instead**
     (`git rm`), even if manual ACs are still waiting to be checked. A one-stage build's only PR is
     the final one, so it just deletes the file.
2. **Scope audit:** go through `git diff <branch below>...HEAD`, this stage's changes only, and tie
   each behaviour change to an AC (or to a refactor it needs). Anything you can't tie to an AC is out of scope: take it out, or stop
   with an Amendment Brief if the build needs it. Put the AC-to-change table in the PR
   description. Updating the findings file needs no AC.
3. `npm run check` passes.
4. The final `npm run qa:play` runs before the PR commit. Add the changelog line, and a new
   mechanic's screenshot, as `docs/process/releases.md` says.
5. In the spec, tick each AC this PR meets (`- [x]`) and fill in its `(check: ...)` with the test
   that checks it, in this PR, not a later one: the next build goes by the ticks. Leave an AC
   unticked until all of its check has been done.
6. Open or update the PR as `docs/process/pull-requests.md` says. Its description links the spec,
   lists its ACs with their checks, shows the screenshot, and ends with the attribution line.
7. Show the PR in the Browser pane:
   `~/.config/iterm2/it2 session set-var --peer-name Browser user.browserURL '<PR URL>'`.

The owner merges. Never merge. Once every AC passes, the last PR sets the spec to
`status: built` and updates its Index row.
