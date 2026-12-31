# Agent guide: Navigation (alpha sandbox)

How to work on this repo. `README.md` says what the game does and how it is played.

## Project

- The game is **Navigation**: a zen canal-building puzzle set in Britain's Canal Mania (England,
  1793). The player is a lord racing rivals to open a canal, but the race is backdrop, not pace:
  no timer, no score. The repo, package and URLs keep the name `canal-boat`.
- A 3D canal-building sandbox for laptops, which must also run smoothly on an iPhone: Vite + strict TypeScript + Three.js (pinned `0.187.0`).
- `npm run build` produces one self-contained file, `dist/index.html` (via `vite-plugin-singlefile`).
- Node 26 (`.nvmrc`). `scripts/setup.sh` (`npm run setup`) installs the tools, locally and in the
  cloud, where `.claude/hooks/session-start.sh` runs it at every session start. Add new tools there.

## Commands

```
npm run setup        # packages; locally also Playwright's Chromium, gh stack
npm run dev          # http://localhost:5173
npm run check        # typecheck, lint, format check, unit tests, build: run before finishing
npm test             # all unit tests (Vitest): the two suites below
npm run test:gameplay  # the game's tests only (--project gameplay)
npm run test:tooling   # the tests of .claude/hooks only (--project tooling)
npm run e2e          # Playwright full run
npm run studio:sheet # look-dev contact sheets of each studio subject (studio-out/); STUDIO=id,id
npm run qa:play      # QA playthrough with screenshots (qa-out/head); works beside `npm run dev`
npm run bench        # frame times of six views on this computer; `-- phone` serves the same page
npm run bench -- stills  # the six views held still, to compare a look before and after
npm run bench -- profile digging  # which parts of a view's frame are slow, run as a phone runs it
FINGERPRINT_OUT=f.txt npm run fingerprint   # state dump of seeds 1-12, to compare refactors
```

## Layout and rules

- `src/core`: game rules only. **No Three.js, no DOM, no `window`/`document`.** Keep it pure so it
  stays unit-testable in Node.
- `src/view`: Three.js rendering. Reads state from `core`; holds no game rules.
- `src/ui`: tuning panel, input helpers, synthesized audio.
- `src/bench`: the measuring page, which `?bench` opens in place of the game: six fixed views, timed
  (whole, or part by part) or held still. Driven by `qa/bench.ts`. When the game is slow, or its
  speed needs checking, use the `/performance-review` skill.
- `src/boot.ts`: starts the game once the loading screen (in `index.html`) has been drawn.
- `src/main.ts`: wires core, view and ui together.
- `src/studio` and `studio.html`: the look-dev studio, served by the dev server only (not built).
- `tests/`: Vitest unit tests (Node environment). Tests of the tooling, not the game, go in
  `tests/tooling/`, and gameplay tests never do. `tests/helpers.ts` `makeGame()` builds a seeded
  game with trees, flowers and the village path off unless a test turns them on.
- `e2e/`: Playwright, uses software WebGL (SwiftShader) so it runs headless.

## Design principles

- **Config drives the world.** Everything should derive from the settings in
  `src/core/config.ts` when it is used, so that changing a setting live re-syncs every part of the
  world it touches. Store the player's decisions (the lines dug), not results worked out from
  settings at the time. The ground is worked out this way (`Pound`, `src/core/pound.ts`). Some
  older code still copies settings when it builds (bridge sizes, stonework); don't add more, and when adding a setting, check that
  changing it live updates the world.
- **One generic kind per thing the canal destroys**, never a special case (see "Shown on paper"
  below, and `src/core/footprint.ts`).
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
  `revision` (`Revised`, `src/core/revised.ts`): the canal, its ground (`Pound`), the spoil (a `RevisedList`), the holding walls,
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
- **The loop:** `/spec <idea>` drafts with the owner until they adopt it, as a one-PR stack
  `adopt-<id>` that the owner merges; `/build`, in a fresh context, stacks its PRs on top
  (`adopt.py` adopts once the owner approves, and `handoff.sh` starts `/build` in iTerm2). While
  `/spec` runs, `spec-guard.py` (in `.claude/hooks`) keeps that session to specs; lift it with
  `! rm .claude/state/spec-session`. See `.claude/skills/spec` and `.claude/skills/build`.

## Read when you need it

- `docs/process/look-dev.md`: before designing a new entity or changing how one looks. It goes
  through the look-dev studio, and the owner's review, before the game world.
- `docs/process/pull-requests.md`: before making a branch or opening, updating or merging a pull
  request. They are GitHub stacks, even a single PR, made with `.claude/hooks/pulls.py`, and the
  owner merges.
- `docs/process/releases.md`: before a release, and before committing any change that players will
  notice, which needs a changelog line in the same commit.
- `TODO.md`: known bugs, skipped tests and open work. Read it before working on QA, e2e tests, speed
  or the look.

## Conventions

- **Keep context small:** search, then read the lines you need. A hook refuses a whole Read of a
  code file over 400 lines. Don't `cat` several files at once, and pipe long command output through
  `tail`.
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
- `reference/` holds the built HTML of 0.0.13-alpha as downloaded. Do not edit it.
