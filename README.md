<h1 align="center"><img src="docs/logo/navigation-logo.svg" alt="Navigation" width="760" /></h1>

<p align="center"><strong>A zen canal-building puzzle, set in the age of Britain's Canal Mania.</strong></p>

_England, 1793._ Thirty years ago the Duke of Bridgewater cut a canal from his coal mines into
Manchester, and the price of coal there fell by half. Now the whole country has caught canal
fever: shares change hands in coffee houses, Parliament passes canal Acts by the dozen, and every
lord with a valley to his name is racing to open a _navigation_, as a canal was then called,
before his neighbours do.

You are one of those lords, with an Act of Parliament, a gang of navvies and a company of masons.
Lay your line across the hills in iron-gall ink, and your crew fells the woods, digs the cut and
banking the canal up over dips and cutting it through rises, while the masons
raise humpbacked bridges. Each line is a small puzzle: the canal can only turn so tight, it can't
cross a deep drop or climb a high hill, and the village and its old footpath are in the way. When the canal reaches the dock,
open the lock, let the water in, and watch the first boat sail the whole way to a cheering quay.

The race is the backdrop, not the pace. There is no timer and no score: just the land, the line
you choose across it, and the quiet satisfaction of seeing water run where you surveyed it.

### [▶ Play it in your browser](https://jademontagu.com/gh/canal-boat/)

Desktop browser with a mouse or trackpad. Alpha: a free-play sandbox, still being shaped.

![A survey line aimed from the lock across the village path: the paper drawing of the bridge it needs stands across the line, the path's new route is laid out in paper strips, and the trees it would fell stand as ink drawings](docs/readme/survey.jpg)

## How it plays

1. **Survey.** Press the brass ring floating at the end of the canal, and aim. The line is drawn as survey ink on a
   parchment wash, with stakes and paper tags, and it will never turn tighter than a boat can.
   Dark ink means it can be dug, cinnabar circles mean out of reach, ochre means something is in
   the way. Survey gravity pulls wide bends onto the tightest turn and keeps straights straight.
2. **See what it costs.** Before you commit, the survey shows the consequences: each tree the
   line would fell stands as a surveyor's ink drawing of a tree, and wherever the line crosses the
   village path, a paper drawing of the bridge it needs, its wings folded forward, stands across it, with the path's
   new line laid out in paper.
3. **Approve.** Click to place the line, then press the wax seal at its end. Trees are chopped and flowers wilt, the crew digs along your line, and the
   masons build a brick or stone bridge wherever the canal crosses the path. Low ground is banked up to
   hold the water, and a small rise is cut through; a line over too deep a drop is blocked.
4. **Reach the dock.** Aim at the compass rose under the column of light. When the canal joins
   the dock, the rose is sealed in red wax.
5. **Open the lock.** The water runs in, your canal boat sails under your bridges, the dock cheers
   it in, and it carries on out of the map.

Every valley is generated from a seed: rolling hills, woodland thick on the slopes, a timber-framed
village round its green, and a footpath that winds along the contours from one map edge to
another. Changed your mind? Undo takes back a whole surveyed line, trees and all.

![A finished canal winding past the village, with "The canal is open." on a paper banner](docs/readme/canal-open.jpg)

![The boat sailing up the finished canal under a stone bridge](docs/readme/boat.jpg)

## Controls

| Action                                    | Input                                                          |
| ----------------------------------------- | -------------------------------------------------------------- |
| Start a survey                            | Click the brass ring at the canal end                          |
| Place the line                            | Click                                                          |
| Approve the line                          | Click its wax seal, or the same spot again                     |
| Cancel the survey                         | Click the ring again, right-click or Esc                       |
| Open or close the lock (resets the water) | Click the lock or the boat, or Space                           |
| Undo / redo a whole line                  | Z (or the parchment scrap, bottom left) / Shift + Z            |
| Pan                                       | Trackpad two-finger scroll, Shift + right-drag, or arrow keys  |
| Orbit                                     | Option + scroll, right-drag, or Q and E                        |
| Zoom                                      | Pinch or mouse wheel                                           |
| Tuning panel                              | Backtick (`` ` ``); **Copy config** copies every value as JSON |

On a touch screen, tap the ring, slide a finger to aim or tap a spot, then tap the seal. Two
fingers move the camera.

Undo also closes the weir, draining the canal. Undo and redo wait while the canal drains or the
crew is at work, and redo waits while the weir is open.

## More about the game

- **Woods and wildflowers** grow from the seed: sparse on flat ground, thick on slopes and up
  the hills, kept clear of the lock, the dock, the supply canals and the village. Undo grows
  felled trees and flowers back.
- **Level water:** the canal keeps the lock's level from end to end. Embankments carry it over
  dips and cuttings take it through rises, up to 1.5 units each way. Over higher land the bed
  climbs, and the water stops where it meets its level. The survey shows the slopes as hachures,
  the short ink strokes old surveyors used, and trees and flowers are cleared as far as they reach.
- **The village path** is an old footpath that follows the contours. Wherever your canal crosses
  it, the masons build a bridge at right angles to the canal and re-route the path over it. Earth
  ramps carry the path up to a bridge over low ground, and a path beside the canal's slopes is moved
  clear of them.
- **The village** of houses, an inn, cottages and a church stands round its green on flat ground.
  The canal cannot pass through it.
- **Sound** is synthesized: chopping, digging, chisel taps, and the lock's windlass ratchet,
  timber groan, chain rattle and knock.
- **Tuning:** almost every number in the game is in the tuning panel, and changes apply live.

The design goals live in [`specs/`](specs/), and what changed in each version is in
[`CHANGELOG.md`](CHANGELOG.md).

## Development

```
nvm install        # the Node version in .nvmrc
npm run setup      # packages, Playwright's Chromium, and gh stack for merging
npm run dev        # http://localhost:5173
npm run build      # single-file build in dist/index.html
```

Vite, strict TypeScript and Three.js. The logo is in [`docs/logo/`](docs/logo/). The build is one self-contained HTML file. Every push to
`main` that changes the game deploys it to the website above. Agents and contributors: see
[`AGENTS.md`](AGENTS.md).

### Checks

```
npm run check      # type-check, lint, format check, unit tests, build
npm run e2e        # Playwright: plays a full run and saves screenshots to e2e/screenshots
```

### QA playthrough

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

### Layout

- `src/core` has all game rules and no rendering: map generation, canal digging, water reach, boat, undo.
- `src/view` is Three.js: terrain mesh and contour shader, water ribbon, lock, dock, boat, camera.
- `src/ui` is the tuning panel and synthesized audio.
- `tests` are unit tests for every logic module, including full-run simulations on 12 map seeds.
  `tests/tooling` tests the scripts agents build with, not the game.
