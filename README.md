# Canal Boat: alpha sandbox

One free-play sandbox for judging how digging, water and the look of the game feel. Desktop only.

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run build      # single-file build in dist/index.html
```

## Controls

- The canal end is a ringed snap point. Hover it to see the buildable line, then click it to start a survey line.
- The route is drawn as survey ink on a parchment wash, with a stake and paper tag at each station, turning no tighter than the minimum radius. Dark ink means it can be dug, cinnabar circles mean out of reach, ochre means blocked.
- Aim at the compass rose at the dock to snap onto it. It is sealed in red wax once the canal is joined. Click again to approve the line. The crew digs the canal along it and the flags disappear as the canal reaches them.
- Right-click or Esc cancels a survey. This is the only way to dig.
- Click the lock or the boat, or press Space, to open and close the weir, which also resets the canal. The weir has its own sound: a windlass ratchet, timber groan, chain rattle and a heavy knock.
- Trackpad: two-finger scroll pans, Option + scroll orbits, pinch zooms. Mouse: wheel zooms, right-drag orbits, Shift + right-drag pans. Arrow keys pan, Q and E rotate.
- Z undoes a whole surveyed line, Shift + Z redoes. Both are blocked while the lock is open or the crew is digging.
- The backtick key opens the tuning panel. **Copy config** copies every tuned value as JSON.

## Survey gravity

A survey line near the tightest turn the canal can make is pulled onto it, harder the closer it is, so wide sweeping bends snap to the radius limit. Within a few degrees of straight ahead there is no gravity, so long straight lines stay straight. The turning circles show faintly while you survey, and the one near the cursor glows with the pull. The strength, range, no-gravity angle, snap radii, flag spacing and marker size are all in the tuning panel under Survey.

## Trees and wildflowers

Woodland grows across the map from the map seed: sparse on flat ground, thick on steep slopes and up on the hills, in loose clumps, kept clear of the lock, dock, both supply canals and the village. Patches of wildflowers grow on gentle ground. When you approve a survey line, every tree and flower the canal will run through is cleared first, all at the same moment, before any digging starts: trees are chopped down (they shake under three blows, fall away from the canal, and fade), flowers wilt, turn brown and vanish. Undo grows them back. Tree and flower densities (applied on a new map) and the chopping and wilting times are in the tuning panel under Nature.

## Retaining walls

After the crew digs, the masons raise stone retaining walls along any bank where the ground is too low to meet the water's edge, so the water never floats. The water stops at the wall face. Undo removes the walls with the line.

## Completing the canal

When the boat reaches the dock the canal is complete. The boat moors, its passengers walk ashore and join the crowd, then it carries on along the outflow canal and leaves the map. Hovering the weir, boat, dock or village shows a light edge shimmer.

## The map

- A timber-framed English village (houses, an inn, cottages and a church around a green) stands on flat ground on the far side of the hill from the route. The canal cannot pass through it, and the guaranteed route to the dock never goes near it.
- A shimmering column of light, a glow and rising sparkles mark the dock, with a compass rose and a surveyor's staff. The column goes out when the canal is joined to the dock, and the rose becomes a wax seal.
- People wait on the quay and cheer when the boat docks. Villagers stand about on the green.

## Checks

```
npm run check      # type-check, lint, format check, unit tests, build
npm run e2e        # Playwright: plays a full run and saves screenshots to e2e/screenshots
```

First time only: `npx playwright install chromium`.

## QA playthrough

```
npm run qa          # plays seed 7 with real mouse and keyboard input, then writes the QA report
npm run qa:judge    # optional: adds an AI review of the screenshots against the specs
```

The playthrough hovers and clicks the canal end, aims and approves survey lines, aims one into the
village and right-clicks to cancel it, aims one across the village path to show its bridge, surveys
the last stretch into the dock, clicks the lock, and zooms and pans the camera. Only the middle of
the route is fast-forwarded through the test hook, and while it waits for digging, building, the
water and the boat, the game runs `QA_TIME_SCALE` times faster (default 6), back at real time for
each screenshot. Before every action it saves a screenshot and the game state, and it checks the
result.

The report is `qa-out/report.html` (self-contained, with every screenshot) and `qa-out/report.md`.
If `qa-out/base` holds a run of another commit (`QA_APP_DIR=<checkout> QA_OUT=qa-out/base npm run
qa:play`), the report shows both side by side.

`QA_MODEL` picks the judge's model: `claude-haiku-5-5` (default), `claude-sonnet-5-5` or
`claude-opus-5-5`. There are two ways to run the judge:

- `npm run qa:judge` calls the Anthropic API, billed to a Claude Console account. It needs API
  credentials (`ant auth login`, or `ANTHROPIC_API_KEY`).
- `npm run qa:judge:claude-code` runs the same review through Claude Code (`claude -p`), on your
  Claude plan's usage instead of API billing. It is for local runs only, and Claude Code gets no
  tool but Read, to open the screenshots.

Every night (16:00 UTC), the Nightly QA workflow runs on `main`, but only when the game or its
specs (`specs/`) changed since the last nightly run that passed. It plays `main` and that last
passing commit side by side, and publishes the report in the run summary and as an artifact
(kept 30 days). Every report is also kept on the
[`qa-reports` branch](https://github.com/JMontagu/canal-boat/tree/qa-reports), one folder per run
with an index in its README. The
AI judge runs when the `ANTHROPIC_API_KEY` repository secret is set; the `QA_MODEL` repository
variable picks the model. To run it at any time, use Actions, Nightly QA, Run workflow (tick
"force" to run even if nothing changed).

## Layout

- `src/core` has all game rules and no rendering: map generation, canal digging, water reach, boat, undo.
- `src/view` is Three.js: terrain mesh and contour shader, water ribbon, lock, dock, boat, camera.
- `src/ui` is the tuning panel and synthesized audio.
- `tests` are unit tests for every logic module, including full-run simulations on 12 map seeds.
