# Agent guide: Navigation (alpha sandbox)

Instructions for coding agents working in this repo. Read `README.md` for what the game does and
how it is played. This file covers how to work on it.

## Project

- The game is **Navigation**: a zen canal-building puzzle set in Britain's Canal Mania (England,
  1793). The player is a lord racing rivals to open a canal, but the race is backdrop, not pace:
  no timer, no score. The repo, package and URLs keep the name `canal-boat`.
- A desktop-only 3D canal-building sandbox: Vite + strict TypeScript + Three.js (pinned `0.187.0`).
- `npm run build` produces one self-contained file, `dist/index.html` (via `vite-plugin-singlefile`).
- Node 20 or newer.

## Commands

```
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck, lint, format check, unit tests, build: run before finishing
npm test             # unit tests only (Vitest)
npm run e2e          # Playwright full run; first time: npx playwright install chromium
npm run studio:sheet # look-dev contact sheets of each studio subject (studio-out/); STUDIO=id,id
npm run qa:play      # QA playthrough with screenshots (qa-out/head); works beside `npm run dev`
FINGERPRINT_OUT=f.txt npm run fingerprint   # state dump of seeds 1-12, to compare refactors
```

## Layout and rules

- `src/core`: game rules only. **No Three.js, no DOM, no `window`/`document`.** Keep it pure so it
  stays unit-testable in Node.
- `src/view`: Three.js rendering. Reads state from `core`; holds no game rules.
- `src/ui`: tuning panel, input helpers, synthesized audio.
- `src/main.ts`: wires core, view and ui together.
- `src/studio` and `studio.html`: the look-dev studio, served by the dev server only (not built).
- `tests/`: Vitest unit tests (Node environment). `tests/helpers.ts` `makeGame()` builds a seeded
  game with trees, flowers and the village path off unless a test turns them on.
- `e2e/`: Playwright, uses software WebGL (SwiftShader) so it runs headless.

## Design principles

- **Config drives the world.** Everything should derive from the settings in
  `src/core/config.ts` when it is used, so that changing a setting live re-syncs every part of the
  world it touches. Store the player's decisions (the lines dug), not results worked out from
  settings at the time. Some older code still copies settings when it digs or builds (the carved
  ground, bridge sizes, stonework); don't add more, and when adding a setting, check that
  changing it live updates the world.
- **One generic kind per thing the canal destroys.** Anything the works clear away is handled by
  kind, never as a special case (see "Shown on paper in the survey" below, and
  `src/core/footprint.ts`).
- **Don't over-fit hard problems.** Get the realistic cases working and tested, accept imperfect
  behaviour in rare or synthetic edge cases, and record those limits in the spec. Check that a
  failing test input is one the game can produce before chasing it.

## Architecture

- Favour small modules with one job each. A module should be easy to describe in a sentence and
  test on its own; split one that grows a second job.
- Add a new feature as a new unit (a module, or a class with a narrow interface) that the rest of
  the game calls, not as more code inside `Game` (`src/core/game.ts`). `Game` is the core loop
  only: it sequences the phases, advances time, runs the lock and keeps undo and redo. It does not
  hold entities:
  - `Site` (`src/core/site.ts`) is the map and everything the works change on it: ground, canal,
    spoil, walls, trees and flowers, village path. Views read it as `game.site`.
  - `LineJob` (`src/core/lineJob.ts`) works one approved line through clearing, digging and
    building, and hands `Game` the line's undo step when done.
  - `LockRun` (`src/core/lockRun.ts`) is the water and the boat, as `game.lockRun`.
- Three seams exist for this:
  - **Running over time:** an `Activity` (`src/core/activity.ts`) is something that runs over
    time: `update(dt, time)` (true once done), `focus(time)` for the camera, `blocksEditing`, and
    optionally `changes()`, recorded as one undo step when it is done. `LineJob` and `LockRun` are
    activities; `Game.update`, `Game.blocked` and `Game.focus` just iterate the running ones.
  - **Undo:** a history entry is a list of reversible changes (`src/core/changes.ts`). A feature
    that alters the map records its own change, which knows how to apply and revert itself, so
    undo and redo never need per-feature code.
  - **Building after digging:** the masons work through one build queue (`src/core/buildQueue.ts`).
    A feature that builds something along a dug line plans its own timed build items, adds its
    planner to `Site.planners`, and `LineJob` runs the queue.
- **Shown on paper in the survey:** anything the works clear away is a kind in
  `CLEARABLE_KINDS` (`src/core/clearables.ts`); code that handles kinds uses `ByKind<T>`, so a new
  kind fails to compile until every place handles it. While the player aims, the survey marks
  what a line would clear (`game.surveyClearing.marked[kind]`) and `PaperCutouts`
  (`src/view/paperCutouts.ts`) draws each marked item as an ink drawing on cut-out parchment. To
  add a kind: list it, give it a row in `NatureState`'s kind table (items, margin, state,
  clearing time, and whether the digging waits for it), write a `PaperSubject` for it (its
  drawing's texture, size and where each item stands, as `treePaper` does), have its 3D view hide
  `MARKED` items (`markedState`), and add the subject to `World`'s paper list.
- Keep views the same way: one view class per thing drawn, reading core state. It implements
  `View` (`src/view/view.ts`), `update(frame)`, where the `Frame` carries the frame's real `dt`,
  the animation `time`, the play time `gameTime`, the settings and the contour strength. Add it to
  `World`'s list of views, which `World.update` runs in order.
- **Telling what changed:** each part of `Site` that the works change counts its changes in a
  `revision` (`Revised`, `src/core/revised.ts`): the canal, the spoil and walls (`RevisedList`s),
  the trees and flowers, and the village path; `Site.revision` sums them. Change a part only
  through its own methods, which count the change, and have a view or cache that redoes work on
  change compare the revision it last saw.

## Specs

- `specs/` defines the build goals. See `specs/README.md` for statuses and the index.
- `specs/game-spec-v0.1.md` is the original game spec. Its design pillars still hold; where it
  disagrees with a system or build spec, the newer spec wins.
- Before changing behaviour, read the system spec in `specs/systems/` and the current build spec in
  `specs/builds/`. Build against specs with status `adopted`; ask before building from a `stub` or
  `draft`.
- **Spec first.** A new feature or a behaviour change starts as a change to its system spec only
  (behaviour, acceptance criteria, decisions), which the owner approves before any code is
  written. Scope that comes up while building goes back through the spec the same way.
- Cite acceptance criteria (`survey AC-2`) in tests and commit messages. When behaviour changes,
  update the system spec in the same change.
- **The loop:** a feature goes through `/spec <idea>` (draft with the owner until they adopt it;
  the adoption is opened as a one-PR stack, `adopt-<id>`, which the owner merges), then `/build`
  in a fresh context, stacking its PRs on top of the adoption's. A Stop
  hook (`.claude/hooks/handoff.sh`) types `/clear` and `/build` into the iTerm2 session once a
  spec is adopted. While `/spec` runs, `.claude/hooks/spec-guard.py` keeps that session to specs
  (the code is read only by an Explore sub-agent), and `.claude/hooks/adopt.py` does the adoption
  once the owner approves it. To lift the guard by hand: `! rm .claude/state/spec-session`. See
  `.claude/skills/spec` and `.claude/skills/build`.

## New entities: look-dev before the world

A new entity, or a change to how one looks, is designed and refined in the look-dev studio while
it is still cheap to change, and only then put into the game world.

1. **Spec** the entity as for any feature (see Specs).
2. **Studio:** build its view class so it can be drawn on its own, and add a subject for it to
   `SUBJECTS` in `src/studio/subjects.ts`: its variants side by side on flat ground
   (`flatSite`), with a note for the reviewer. Open `/studio.html?subject=<id>` in `npm run dev`
   to orbit round it.
3. **Review:** `STUDIO=<id> npm run studio:sheet` saves `studio-out/<id>.jpg`, one contact sheet
   of every studio camera: front, three-quarter, above, and the player's camera at the game's
   default distance and closest zoom, on grey-and-white checks (one square is one unit) under the
   game's daylight. Show the owner the sheet and refine until they are happy with the design.
4. **World:** only then wire it into the game (`World`, core), and check it there in the QA
   playthrough; its screenshot is the final check, and goes in the changelog.

## Conventions

- Prettier: single quotes, 100-column lines, trailing commas. Run `npm run format`.
- Unused parameters must start with `_` (ESLint).
- Every tunable number belongs in `src/core/config.ts` so it shows in the tuning panel (backtick)
  and in **Copy config**.
- Maps are seeded: keep generation deterministic for a given seed. Full-run simulations on 12
  seeds live in the tests; a change that breaks a seed is a regression.
- Add or update tests with each behaviour change.
- **Refactors change no behaviour, and show it:** run `FINGERPRINT_OUT=<file> npm run fingerprint`
  (`tests/fingerprint.test.ts`, a dump of seeds 1-12 played through) before and after, and `cmp`
  the two files. Add to the dump anything new the refactor could change.

## Pull requests

- Open pull requests as stacks with GitHub's `gh stack` extension, even a change that is a single
  PR. Install it with `gh extension install github/gh-stack`. Don't stack branches by hand:
  twice, commits were stranded on a branch whose PR had already merged.
- `gh stack init <branch>` starts a stack on `main`; `gh stack add <branch>` adds a layer, such as
  one per stage or refactor. `gh stack submit --auto --open` pushes and opens the PRs, linked as
  a stack (the agent's shell is non-interactive, so pass `--auto`; without `--open` they are
  drafts). Then write each description with `gh pr edit <n> --body-file <file>`.
- After anything merges or changes on GitHub, run `gh stack sync`, which rebases each branch onto
  the one below and retargets the PRs. Check what is still open before pushing more.
- `gh stack merge` merges the stack, or everything up to one PR, all at once or not at all. The
  owner merges.

## Releases

- Versions are `0.0.N-alpha`. For a release: bump `package.json`, add
  `release-notes/<version>.md`, add an entry to `CHANGELOG.md` and `release-manifest.json`,
  including the passing unit-test count.
- Between releases, each change that players will notice gets a line under `## Unreleased` at the
  end of `CHANGELOG.md`, in the same commit. A new gameplay mechanic that the QA playthrough shows
  also gets that step's screenshot in `docs/changelog/`, shown in the entry. A PR description can
  show it from `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/changelog/<file>`.
  At a release, the Unreleased entries move under the new version's heading.
- `reference/` holds the built HTML of 0.0.13-alpha as downloaded. Do not edit it.

## TODO

- [ ] Open design questions and the next milestones.
- [ ] Performance budgets (frame time, tree and flower counts).
- [ ] Browsers and hardware the alpha must support.
- [ ] QA step retries: suggested, not ruled on. Left out so far because a retry would have hidden
      a real slowdown (paper flowers under SwiftShader, PR #26).
- [ ] QA camera: the mouse wheel has no effect in the `path-scar` step, so its screenshot is wide.

Look-and-feel build (PR #64), as of 2026-12-23:

- [ ] **Bug, dock steps skipped in QA:** with the new look the QA playthrough fails at `aim-dock`, and
      so at `approve-dock` and `wait-dock`. The camera ends up where it does in a passing run, but
      the click on the canal end starts no survey. It passed before the new look. Cause not known:
      slow frames under SwiftShader are one suspect, picking the canal end another, so check by hand
      that a player can still join the dock (a route dug through the test hook does join it). A clue: the phone e2e test, "tap the canal end", passes alone but fails the same way on a busy machine, before the new look too, so slow frames can lose a press on the canal end. For touch, a press longer than `survey.tapTime` is no tap; the mouse takes another way in and is not yet explained. By the owner's decision (2026-12-23) the three steps are
      kept but don't run (`skip` in `qa/playthrough.spec.ts`). Until they run again, QA does not
      check joining the dock or the boat mooring, `watch-leave` runs without a joined canal, and
      AC-16 is not met. To close: fix it with no time limit raised, then take out the `skip`s.
- [ ] **Bug, older than this build:** dark, jagged-edged patches on flat ground round the lock, dock and
      village. Likely cause, from reading the shader: on ground dead level at a contour's height
      `fwidth` is 0, so the contour ink in `src/view/terrainMesh.ts` fills it instead of drawing a
      line. Suggested fix: no ink where the ground has no slope. Needs the owner's go-ahead, as it
      is outside the spec.
- [ ] **Bug, older than this build, e2e test skipped:** "plays a full run" in `e2e/sandbox.spec.ts`
      fails on its last line, with the same numbers before the new look: 210 wet samples expected,
      247 found. The boat does dock. The check looks out of date, as the water runs on into the
      outflow canal once joined. Suggested fix: expect at least `pathLength`, as the QA step
      `wait-dock` does, then take out the `skip`. Until then nothing in e2e checks a full run (AC-7).
- [ ] Speed: the opening view takes about 243 ms a frame under SwiftShader, against 109 ms before the
      new look and 587 ms when it first went in. Trees are about half of it. Recommended next: draw
      far trees with fewer leaves. On an M4 Pro it runs at 142 fps, against 151 before.
      A mid-range laptop is not yet measured (AC-6).
- [ ] The trees and blooms were simplified for speed after the owner approved their sheets. They match
      at playing distance, but at the closest zoom small dark gaps show between a tree's leaves. Fix
      them, or have the owner accept them, before the in-game review (AC-10).
- [ ] `npm run qa:play` ends with "passed" even when steps fail, unless `QA_STRICT=1` is set. Read the
      `FAILED` and `SKIPPED` lines, not the summary. Recommended: make strict the default.
- [ ] Still to do for the spec: live-recolour tests for ground, tufts, water and sky (AC-15), the
      in-game survey screenshots (AC-12, AC-13), the brushwork check while the camera moves (AC-14),
      the changelog and each AC's check.
- [ ] Recommended: a frame-time benchmark in the repo, so a slowdown shows before the playthrough
      breaks. The one used here was a throwaway script.
