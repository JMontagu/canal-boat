# Audit findings: opening

- Spec: specs/systems/opening.md (the amendment of 2027-01-02 and the redrawn
  specs/systems/opening-storyboard.svg, uncommitted on `adopt-opening` over 2cf6b7d)
- Date: 2027-01-02
- Commit: 069702810a0021db5b1d07a26246524b4a3be3d7 (`origin/claude/confident-bohr-9dcrj7`, stage 1,
  unmerged)

Every `path:line` and fingerprint is of that commit, **not** of the `adopt-opening` tree, which has
none of the opening's code. Read it with `git show 0697028:<path>`. Nothing was run at this audit:
verdicts rest on reading the code, and on measurements by the stage 1 session where said.

That branch's spec differs from `adopt-opening`'s committed one (2cf6b7d) in two lines only: it adds
`src/view/comeDown.ts` to `code:` and `tests/comeDown.test.ts` to `tests:`. The amendment lacks both.

## Verdicts

The amendment's risky assumptions:

- **a. One rise, one peak of about 18, dry cut 3.5 s, cut before light: holds, measured by the stage 1
  session, not re-run here.** Its experiment on seeds 1 to 12 gave one peak of 18 units a second
  with no dip, the dry cut seen over the gates for **at least 3.58 s** and before the light, with
  AC-2 to AC-7's tests passing (those cover 16:10, 402x664 and 390x844). The experiment's code is
  **not committed** (the audit at 3c81306 only records the formula, below), so the build must
  measure again. The margin on 3.5 s is only 0.08 s: the cut must be seen within 0.75 s of the
  rise's start. A hand estimate of the formula's speed (about 17.5 near u = 0.62) agrees.
- **b. AC-4 and AC-7: holds,** same measurement. Height and tilt stay monotonic in the formula.
- **c. Times: holds exactly.** With `floatUp` 2 and `floatBack` 2.25: boat in at 1.5, thud 4.0,
  rise 4.5 to 8.75 (boat at rest 7.2), glint 9.25 to 11.25, ring lit 12.25
  (`src/core/opening.ts:37-48`). Thud to rise is `THUD_PAUSE` = 0.5 s (`:14`, not a setting). The
  clock is 0 at the start press (with the fade, `src/main.ts:882-891`) and `done` at `lit`
  (`opening.ts:137`), which is AC-18's span.
- **d. Silent until play: holds, but not with the code's present gates.** The lapping leaks (see
  Conflicts 1). Otherwise possible: see Sound.
- **e. Upright phone's first view: holds** (built; see Upright). No setting of its own.
- **f. Coming down at 2.5 s, AC-10 and AC-22: holds** by code and unit tests
  (`src/view/comeDown.ts`, `opening.comeDown` 2.5). AC-22's e2e step is not written.

## The one rise

The formula the owner chose, to replace `OpeningCamera.shotAt` (`src/view/openingCamera.ts:83-92`).
`u` runs 0 to 1 from `beats.rise` to `beats.up`, and each part of the framing (s, d, h, turn, tilt) is
`mix(first, middle, ease(u / 0.65)) + (closing - middle) * ease((u - 0.25) / 0.75)`.

- **`floatUp` and `floatBack` only matter as their sum** in it, and `beats.mid` goes. One setting (the
  spec allows it) is the honest form; a new key (say `opening.rise`) also dodges stale saved values.
- **"Passes near" `midHeight`/`midBack`:** by hand estimate the eye comes no closer than about 3
  units to (17 short, 7 up): abreast of 17 short it is about 10 up, and a few units aside.
- Eye travel is about 35 units in 4.25 s. Middle framing and `MID_TILT` 30: `:118-121`.

## Upright

`OpeningCamera.first` (`openingCamera.ts:104-116`), constants `UPRIGHT = { from: 1.2, by: 0.7,
aside: 0.2, turn: 5 }` (`:26`). `upright` eases 0 to 1 as the aspect falls from 1.2 to 0.7; the
distance from the water's edge eases from `startAside` (1.5) to `min(startAside, 0.2)`; the turn is
`atan2(d, startBack)` (aim at the gates' middle) plus 5 degrees times `upright`. So "turns in a
little further" is relative to that aim: in absolute terms, being nearer the water, the upright view
is turned about 20 degrees against a laptop's 24 (computed from the settings, not measured). Tested:
`tests/openingCamera.test.ts:136` (near wall at the picture's edge). The constants are not in config.

## Sound

- `AudioEngine.start` (`src/ui/audio.ts:19-69`) makes the loops: wind through `windGate`
  (`:43-45`), filling, lapping and the boat's hush, all straight to `master`.
- **Lapping is never fully off:** `lapLfo` adds ±0.02 to `lapGain.gain` (`:61-66`), on top of the
  value 0 set before play.
- Suggested: one ambience gain that wind, filling, lapping (downstream of `lapGain`) and hush all
  pass through, shut while `opening !== null`; `bump` (`:118-143`) and the one-shots go to `master`.
  Set it shut before `start()`, as `main.ts:885-886` does for the wind today. It opens with
  `setTargetAtTime`, the wind's 0.8 s constant coming in over about 2 s.
- **"Play begins"** in code is `playOpening` seeing `done` (`main.ts:748-763`): `opening = null` and
  `loading.open()` lets input through, so a survey can first be started. Keying the ambience on
  `opening !== null` covers a skip too, once the skip ends the opening the same way.
- **No other sound can happen before then:** the loading screen swallows every input at window
  capture (`src/ui/loadingScreen.ts:122-135`), so no canvas, key or undo-button handler runs, and
  the start press itself only starts audio. Nothing in the game runs during the opening, so no event
  sound fires. No menu or skip sound exists; stages 2 and 4 must add none.
- Creaks come only from `setBoat` (`audio.ts:106-116`), driven in play by `setCanal` with a moving
  boat, which is false until the weir opens.
- Every press during the opening calls `start()` again to resume a suspended context (the `wake`
  callback): keep.

## Stage 2 to 4 findings

**Skipping (AC-9).** From any pose on the path, easing position, turn and tilt to the closing pose in
1 s clears everything (checked on the two-rise path; the one rise runs between the same ends, and
the AC-7 test should cover it). Peaks about 65 units and 90 degrees a second from the first pose.
**`Opening.time` must not jump to the end:** `update` fires the thud when time crosses the touch, and
AC-16 wants none. Skip needs its own state. A press that skips must not reach the game: the gate
opens by event time, so a long-held gesture's `pointerup`/`click` can arrive after it opens; swallow
the whole gesture. The menu's own release must not count as a skip.

**Glint and ink (closing view unchanged, so these stand).** The column stands on the picture's middle
line, right over the ring. Camera, light and canal end are in line in plan, so an arc in that
vertical plane draws as a straight drop: the glint reads as an arc only by swinging sideways, along
the canal's axis produced (32 to 39 degrees off the line by seed), to the side away from the boat,
joining the axis within about 16 of the end to stay in the picture at 390x844. An apex up to about
H + 20 is in the picture and clears hill and trees. Work the path out once per map.
**Ink:** 8 units from s = 6 to 14 reach 0.45 of the half-width at 390x844, seen at about 32 degrees
down; the ring covers its first 2. `SurveyGuide` draws an 8-unit line from the end on ring hover
(`HOVER_LINE`, `src/view/surveyGuide.ts:50,340-344`), with wash, banks, ticks and end bar
(`:593-675`): give the single stroke its own view, reusing `InkStrips` (`:84`, private: export it)
and `INK`. Nothing grows there (woodland 16 from the lock, flowers 14, path 7). The canal's end is
s = 6, the last point of `map.stub`; the stub is pushed in at build (`src/core/site.ts:58`).
At 136 away haze takes about 15% of the land's colour (`main.ts:57`); the light ignores fog.

**Start menu.** `LoadingScreen.waitForStart` (`loadingScreen.ts:96-100`) is the placeholder ("Press to
start"); the menu replaces it. The gate stops propagation, so **listeners on a button in the page
never fire**: drive the menu from `filter`, or let its events through. `StartPress` (`:62-72`) has no
slide-off. `Press` (`src/ui/press.ts`) has release and slide-off rules; `Pressable.name` is
`'ring' | 'seal'`. Seal: `src/view/sealShape.ts` is pure, so a 2D canvas can shade the stamp, as
`src/ui/undoButton.ts:90-105` draws parchment; colour `#92101c` (`waxSeal.ts:98`).

## Geometry

`src/core/mapgen.ts:309-318,443-452`, `src/core/groundShape.ts:46-71`.

- `s` is distance along the lock's axis from its centre, positive towards the stub; `d` sideways.
  `H` = 6 is water level and the flat ground round the lock. Heights are above H.
- Lock at (-50, a), dock at (50, b), a and b in [-10, 10]; map ±63.75. Stub heads 25.6 to 41.3
  degrees off +x. Dock is 100 to 102 from the lock, 30 to 37 degrees off the stub's heading, and the
  line from the dock through the canal's end (s = 6) lies 32 to 39 degrees off the canal's own.
- Lock (`src/view/structures.ts:35-70`): walls at d 1.7 to 2.2 under beams at d 1.56 to 2.34, top
  0.84, s -2.45 to 2.45; posts top 1.14. Gates shut flat at s = 2.2, top rail face s = 2.05
  (`src/core/lockGates.ts`), 0.44 to 0.56 high.
- Boat: 9 long, half width 0.76, nothing above 1.24; at rest bow s = +2, stern -7
  (`src/core/boat.ts:4`). The dry cut runs to about s = 8.75 (sloped end).
- Hill 6.5 high midway. Light column 18 tall, radius 0.95 (`src/view/goal.ts:3-4`). Trees 3.3 to 5.6
  (`src/view/trees.ts:36-39`).
- Field of view 45 (`src/view/cameraRig.ts:6`); horizontal half-angle 33.5 degrees at 16:10, 14.1 at
  402x664, 10.8 at 390x844.
- **Closing view** (`openingCamera.ts:127-161`): 30 up, 40 behind the end on the light's line, tilt
  25; turns aside only as far as the boat needs (not at 16:10 or 402x664, under 3 degrees at
  390x844; `MOST_ASIDE` 5, `INSIDE` 0.92). The eye is about 20 beyond the map's edge.

## Conflicts

1. **The thud is not the only sound with the present gates:** the lap LFO leaks soft lapping from the
   moment audio starts (`audio.ts:61-66`). Only `windGate` is gated. This is also drift in play from
   [audio](../systems/audio.md) ("soft lapping while the canal is full"). The build must gate it,
   and AC-21's test should check the chain, not only the gain values.
2. **AC-1 says releasing starts,** but Space and Enter start on `keydown` (`loadingScreen.ts:62-72`).
   For stage 4: wake the sound on `keydown` (`keyup` is no user activation), start on `keyup`.
3. **`code:`/`tests:`** lack `comeDown.ts` and `comeDown.test.ts` (on the stage 1 branch). Stage 1
   also touched `cargoBoat.ts` (rock), `goal.ts` (export) and `world.ts` (staged boat), unlisted.
   `glint.ts`, `inkTrail.ts`, `startMenu.ts`, their tests and `e2e/opening.spec.ts` do not exist yet.
4. **Specs it changes:** look-and-feel AC-21 (input from the start of the fade, line 270), its
   "start button or menu" out of scope (line 385) and "fades ... to show the opening view" (138);
   audio.md's behaviour list; camera-and-controls has no automatic move but following; survey (a
   press while the camera comes down). Existing drift: survey AC-21, 31, 32 name
   `tests/endPress.test.ts`, which does not exist.

Nothing makes the amendment impossible, and no figure in it was found wrong.

## Already there

- Stage 1: clock and boat staging (`src/core/opening.ts`), camera path (`openingCamera.ts`), first
  survey's come-down with re-aim and still-press (`comeDown.ts`, `main.ts:312-335,366-371,489-493`,
  `press.ts` `pressedStill`, `touchInput.ts` `reaim`), `cameraRig` `standAt`/`takeOver`/`pose`, the
  thud, staged wake and rock, the ring's `fadeIn` (`src/view/canalEnd.ts:17,150`), `opening.play`
  off, start press and loading gate, `__canalBoat` `opening`/`comingDown`.
- Beneath it: loading parchment and `look.loadingFade`, the boat's waiting place, the supply canal,
  dry cut, gates, dock light, ring, seal shape and press rules.

## Seams

- `Game` did not change and should not: no `Activity`, undo change, build queue or `CLEARABLE_KINDS`.
- Units: `Opening` (timeline, pure), `OpeningCamera` (path), `ComeDown` (rig move and cancel latch);
  still to come `glint.ts`, `inkTrail.ts`, `src/ui/startMenu.ts`. `main.ts` is where growth goes
  (stage 1 added some 150 lines of wiring: staging, aim, cancel sources); keep skip behind
  `Opening`'s and `OpeningCamera`'s interfaces.
- `World.staged` is how `BoatView` and `BoatWaterView` are told where the opening has the boat.
- Config: `opening` group (`src/core/config.ts:441-464`), a panel row per key
  (`src/ui/panel.ts:174-196`, `tests/panel.test.ts`). Constants outside config: `THUD_PAUSE`,
  `DRIFT_BACK`, `DRIFT_ON`, `TOUCH_SPEED`, `ROCK_TIME`, `ROCK_PERIOD` (`opening.ts:9-19`),
  `MID_TILT`, `INSIDE`, `MOST_ASIDE`, `UPRIGHT` (`openingCamera.ts:11-26`), and the rise's 0.65 and
  0.25.
- Started only from `run()` (`main.ts:858-895`), never `build()`: AC-11. The bench branch stays ahead.

## Look-dev

- New looks, studio first (AC-14): the start menu at rest and pressed, laptop and phone (a DOM
  subject like `undo-button`, `src/studio/subjects.ts:244`), and the glint with its ink trail (a new
  subject; `canal-end` at `:391`). The ring, boat, lock and light keep their looks.
- Judge the glint's sideways swing. The light is pale against the sky low down; the closing view sees
  it against land.

## Performance risks

- Menu (one DOM element), one glint, one ink mesh: negligible. The amendment adds no cost, and lowers
  the camera's peak (about 30 to 18 units a second).
- **The closing view sees nearly the whole map** from 30 up: more grass tiles and trees than the
  gameplay view (grows with the map), `grass.thin` running as the eye moves
  (`src/view/grass.ts:189`). It is also where the game idles. Worth a bench view of that pose.
- Come-down: a moving camera plus a survey replanned every frame (planner, path sketch, clearing
  preview, paper cut-outs) under a still cursor or finger (`main.ts:490-493`, `touchInput.ts:185-188`).
  Check on a phone (AC-15).
- The first shot's moving boat redraws shadows (`src/view/shadowPace.ts`).
- `OpeningCamera.forShape` keys its cache with `JSON.stringify` every call (`openingCamera.ts:95-101`):
  small, but per frame.
- SwiftShader: keep `play` off except in the opening's own e2e and QA scenario; frame time is capped
  (`src/core/clock.ts:7`), so e2e steps should not rely on wall time.

## Build notes

- **Stage 1 is on `origin/claude/confident-bohr-9dcrj7` and the next build needs that code.** That
  branch also changed this findings file and the spec's `code:`/`tests:` lines: expect this file to
  conflict when stacked; this version replaces the branch's.
- **Order:** the changes to the rise and sound; then skip and once-per-load, the start menu, glint,
  ink trail and ring. **No pause for AC-20** (the owner has judged every part). **The AC-14 studio
  sheet pause still stands**, and AC-15's playtest.
- **Delete or change for the removed water, creaks and `creakDelay`:**
  - `src/core/opening.ts`: `creak` in `OpeningBeats` and `openingBeats` (`:21,47`), `OpeningSound`
    (`:72-76`), `get sound` (`:150-157`).
  - `src/core/config.ts` `creakDelay` (`:263-264,445`); `src/ui/panel.ts:179`.
  - `src/ui/audio.ts`: the `OpeningSound` import, `setOpening` (`:83-96`), `setBoat`'s `near` (the
    26 times loudness). `creak`, `creakAt` and `setBoat` stay for play.
  - `src/main.ts:827` and `:885`: the `setOpening` calls, for the ambience gate.
  - `tests/audio.test.ts:179-210` (keep the bump test); `tests/opening.test.ts:107-121` and
    `...opening.sound` in its `play()`; `tests/openingCamera.test.ts:145,156` ("after the creaks").
- **The wind hold-back is not simply deleted:** the wind must still be silent until play. What goes is
  its release at the rise (`wind: time >= beats.rise`); `windy`/`setWind`/`windGate` are replaced by
  the wider gate, and `setCanal`'s `setWind(true)` (`audio.ts:74`) with it.
- **Tests for the rise and length:** `tests/openingCamera.test.ts:297-318` (near-pause) and
  `beats.mid` at `:176`; `tests/opening.test.ts:91-105` (10.5 to 11.5, `floatUp = floatBack = 0.5`).
  AC-19 needs new tests: one speed peak with no dip, and the cut in view 3.5 s of the rise on seeds
  1 to 12. Say what counts as "in view": the existing AC-5 test takes the bed at s = 8.5 in the
  picture, with the sight line over the gates' top rail at first sight.
- **Saved settings override defaults** (`ConfigStore` stores the whole config): a browser that saved
  any setting keeps `floatUp` 1.5 and `floatBack` 1.75. Renamed keys avoid it; removed keys are
  ignored.
- The CHANGELOG line calls it a rough version to judge its pace: reword when it lands.
- AC-13's fingerprint has not been run for stage 1.
- `opening.play` off must leave today's page load exactly. `#fps` may stay (AC-12).
- `warmUp` uses `build()`'s camera (`main.ts:172`); consider warming the first shot too.
- `e2e/loading.spec.ts` and the other e2e and QA runs set `opening: { play: false }`.
- `.claude/hooks/adopt.py` commits everything changed under `specs/`, the SVG included.

## Stages

1. **Rough moving version** (AC-3, 4, 7, 10, 18, 19, 22; the unit tests of AC-2, 5, 6, 16, 21).
   **Built; the owner has judged it** (2027-01-02), and the spec's changes to the rise and sound are
   still to make. Before its PR: the e2e step of AC-22, the fingerprint, `npm run e2e` and
   `npm run qa:play`, then tick its ACs.
2. **Round the opening** (AC-9, 11, 13, and the skip clauses of AC-16 and 21): skipping, once per
   page load, no trace. Not started.
3. **Studio looks** (AC-14): start menu, glint and ink trail. Not started; pauses for the owner.
4. **In the game** (AC-1, 8, 12, 15, 17, and the QA checks of AC-2, 5, 6): menu, glint and ink
   wired in, and the specs under "What this changes" updated. Not started.

## Code map

- `src/main.ts` `cb98b913c68c` wiring: build, input, aim, opening staging, sound, frame loop, run
- `src/boot.ts` `17271b6edde8` starts the game after the loading screen is drawn
- `index.html` `97a1bcd73934` the loading screen, fps, banner, styles
- `src/core/opening.ts` `e4e5c507d0ab` the opening's clock, boat and sound cues
- `src/view/openingCamera.ts` `91aaac8c5045` the camera's path
- `src/view/comeDown.ts` `dd6ddffa5d69` gameplay view and the come-down
- `src/ui/loadingScreen.ts` `13c4077cdac8` input gate, start press and fade
- `src/ui/audio.ts` `076b726dbc01` synthesized sound, ambience loops, thud
- `src/ui/touchInput.ts` `0ad1d900c424` touch aiming, re-aim, presses
- `src/ui/press.ts` `dd002e37d772` press and release rules
- `src/ui/undoButton.ts` `88b0d346f546` the undo scrap, DOM canvas precedent
- `src/ui/panel.ts` `65ca5a522169` tuning panel schema
- `src/core/config.ts` `47f38ed34b57` settings and storage
- `src/core/mapgen.ts` `7e765e52e526` lock, dock, canals, trees, flowers
- `src/core/groundShape.ts` `c0ba7c0690e6` the hill and flat pads
- `src/core/heightmap.ts` `3921c6056b0c` surface and raycast
- `src/core/boat.ts` `e953b3dd5eb1` where the boat waits
- `src/core/lockRun.ts` `e26524f8a32c` pose, stern path, trail
- `src/core/waterArea.ts` `5a7d137e9e90` water width and wake clipping
- `src/core/lockGates.ts` `af2c41088183` gate measurements
- `src/core/site.ts` `ac094b847a12` pushes the stub into the canal
- `src/core/clock.ts` `6810dfda7ea1` frame time caps
- `src/view/cameraRig.ts` `b369e76be07e` camera limits, posing and following
- `src/view/boatView.ts` `bc801a51572e` places the boat
- `src/view/boatWaterView.ts` `0386eda184ed` wake and waterline
- `src/view/cargoBoat.ts` `873dcecf7b08` boat model, bob and rock
- `src/view/goal.ts` `796e8e270c7c` the dock light
- `src/view/canalEnd.ts` `26482260d098` the ring
- `src/view/world.ts` `40e6a0490ab7` views, the staged boat
- `src/view/waxSeal.ts` `01cd706bb5cb` the seal mesh
- `src/view/sealShape.ts` `60cfbea4ffea` the stamp's shape, pure
- `src/view/structures.ts` `fa1a5cfdac2f` the lock and gates
- `src/view/trees.ts` `c4f5a8433c4b` tree height
- `src/view/grass.ts` `4a338c499cff` grass drawn and thinned by sight
- `src/view/shadowPace.ts` `065dc5b1a81f` when shadows are redrawn
- `src/view/surveyGuide.ts` `7414037d47f9` owns the dock light and the ink strokes
- `src/studio/subjects.ts` `6d9276307a0f` studio subjects
- `tests/opening.test.ts` `6b8bad6efc9e` clock, boat, length, sound cues
- `tests/openingCamera.test.ts` `a730b6147978` the path's framing, clearance and speed
- `tests/comeDown.test.ts` `a429cc5e76bc` the come-down
- `tests/audio.test.ts` `5a9de5ccf2a3` sound engine tests
- `tests/loadingScreen.test.ts` `256f5aa4ca93` input gate and start press
- `tests/panel.test.ts` `d66fbc94a880` every setting needs a control
- `e2e/loading.spec.ts` `5fc9dfad39ff` loading screen tests
- `specs/systems/audio.md` `123a122f223b` the sound spec it changes
- `specs/systems/look-and-feel.md` `1aab7319fac8` the loading screen spec it changes
- `.claude/hooks/adopt.py` `34cbf33adbcb` what adoption commits
