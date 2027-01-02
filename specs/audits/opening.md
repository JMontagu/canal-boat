# Audit findings: opening

- Spec: specs/systems/opening.md (adopted, amended 2027-01-02, with
  specs/systems/opening-storyboard.svg; `adopt-opening` ae18a0e, PR 176)
- Date: 2027-01-02
- Commit: 069702810a0021db5b1d07a26246524b4a3be3d7, the audited code
  (`origin/claude/confident-bohr-9dcrj7`, stage 1, unmerged)

Every `path:line` and fingerprint is of that commit, **not** of the `adopt-opening` tree, which has
none of the opening's code. Read it with `git show 0697028:<path>`. Nothing has been run by an
auditor (auditors only read): "measured" means by the stage 1 session, "by hand" means worked out
from the code.

## Verdicts

1. **One 4.25 s rise, one peak of about 18, past (7 up, 17 short) and over the gates, AC-5 and AC-7:
   holds, measured.** On seeds 1 to 12 there was one peak of 18 units a second with no dip, the dry
   cut was seen before the light, and the tests for AC-2 to AC-7 passed at 16:10, 402x664 and
   390x844. The experiment is **not committed**, only its formula (below), so the build must measure
   again. By hand the speed is about 17.5 near u = 0.62, and the eye comes no closer than about 4 to
   the point (17 short, 7 up): abreast of it, it is about 10 up and 4 to 5 to one side, so not
   quite "over the canal".
2. **Dry cut in the picture 3.5 s of the rise (AC-19): holds.** Measured at least 3.58 s over the
   gates. By hand, a bed 1 deep at s = 8.5 clears the gates' top rail about 0.5 s into the rise.
   The margin depends on which point is tested: see Build notes.
3. **Times (AC-18): holds.** With a 4.25 s rise: boat in at 1.5, thud 4.0, rise 4.5 to 8.75, glint
   9.25 to 11.25, ring lit 12.25 (`src/core/opening.ts:37-48`). The boat's drift back and easing
   forward end at 7.2, before the camera; its rock goes on to 10.0, which AC-8 allows. The clock is
   0 at the start press (`src/main.ts:882-891`) and `done` at `lit` (`opening.ts:137`).
4. **Silent until play (AC-16, AC-21): holds, but not with the present gates.** The lapping leaks,
   and stage 1's water and creaks must go (Conflicts 1, Sound, Build notes).
5. **Coming down (AC-10, AC-22): holds, built** (`src/view/comeDown.ts`, `opening.comeDown` 2.5),
   with unit tests. AC-22's e2e step is not written.
6. **Closing view (AC-6): holds, built and tested** (`openingCamera.ts:127-161`,
   `tests/openingCamera.test.ts`). At most 0.08 of the column hidden, measured. The new rise does
   not change the view.
7. **Glint arc and ink (AC-8, AC-17): holds by hand; nothing is built or measured.** On a 390x844
   phone the sideways swing has little room (Stage 2 to 4 findings).
8. **Start menu presses and skip leaks (AC-1, AC-9): holds by hand,** if the menu is driven from the
   loading screen's filter and the skip is taken from `pointerdown` or `keydown` only.

## The one rise

The owner's chosen formula, to replace `OpeningCamera.shotAt` (`src/view/openingCamera.ts:83-92`).
`u` runs 0 to 1 from `beats.rise` to `beats.up`, and each part of the framing (s, d, h, turn, tilt)
is `mix(first, middle, ease(u / 0.65)) + (closing - middle) * ease((u - 0.25) / 0.75)`.

- `opening.rise` (new key) replaces `floatUp` and `floatBack`; `beats.mid` goes.
- Height and tilt stay monotonic. Eye travel is about 35 units. Middle framing and `MID_TILT` 30:
  `openingCamera.ts:118-121`.

## Upright

`OpeningCamera.first` (`openingCamera.ts:104-116`), constants `UPRIGHT = { from: 1.2, by: 0.7,
aside: 0.2, turn: 5 }` (`:26`). `upright` eases 0 to 1 as the aspect falls from 1.2 to 0.7; the
distance from the water's edge eases from `startAside` (1.5) to `min(startAside, 0.2)`; the turn is
`atan2(d, startBack)` (aim at the gates' middle) plus 5 degrees. In absolute terms the upright view
is turned about 20 degrees against a laptop's 24 (by hand). Tested:
`tests/openingCamera.test.ts:136`. The constants are not in config.

## Sound

- `AudioEngine.start` (`src/ui/audio.ts:19-69`) makes the loops: wind through `windGate`
  (`:43-45`), filling, lapping and the boat's hush, all straight to `master`.
- **Lapping is never fully off:** `lapLfo` adds ±0.02 to `lapGain.gain` (`:61-66`), on top of the
  value 0 set before play.
- Suggested: one ambience gain that wind, filling, lapping (downstream of `lapGain`) and hush all
  pass through, shut while `opening !== null`; `bump` (`:118-143`) and the one-shots go to `master`.
  Set it shut before `start()`, as `main.ts:885-886` does for the wind today. It opens with
  `setTargetAtTime`; the wind's 0.8 s constant comes in over about 2 s.
- **"Play begins"** is `playOpening` seeing `done` (`main.ts:748-763`): `opening = null` and
  `loading.open()` lets input through. Keying the ambience on `opening !== null` covers a skip too,
  if the skip ends the opening the same way.
- **No other sound can happen before then:** the loading screen swallows every input at window
  capture (`src/ui/loadingScreen.ts:122-135`), and nothing in the game runs during the opening.
  Stages 2 and 4 must add no menu or skip sound.
- Creaks come only from `setBoat` (`audio.ts:106-116`), driven in play by `setCanal` with a moving
  boat, which is false until the weir opens.
- **The owner (2027-01-01): keep the thud as it is** (`bump`, made loud enough for a phone's
  speaker in 4c6750d). The start press wakes the sound again on `touchend` and `click`
  (the `wake` callback): keep. An iPhone's ringer switch silences it all.

## Coming down (built)

- `ComeDown` interpolates the rig's target, azimuth (short way), polar and distance to
  `gameplayView` (`src/view/comeDown.ts:6-14`), which `build()` also uses (`main.ts` `build`), so the
  end is exact. Made when the opening ends, dropped by `build()`. Started by `onSurveyStart`
  (`main.ts:136`).
- While it moves, `rig.track` is not run (`main.ts:795`), so an approval is followed once it
  settles.
- `takeCamera` (`main.ts:367`) is what every camera control calls first; the weir cancels at
  `main.ts:123`. A right click that only cancels the survey does not count. A stray trackpad scroll
  at the closing view leaves the player 30 up for good (momentum from a scroll made during the
  opening can too).
- `aimAgain` (`main.ts:489-493`) and `TouchInput.reaim` keep the line under a still cursor or
  finger. Presses made meanwhile use `pressedStill` (`src/ui/press.ts`). A second mouse click at the
  same screen place presses the seal though the land has moved (`stillThere`).
- The move: eye travels 24 to 26, turns 32 to 39 degrees and tilts 25 to 33, never under 24 up.

## Stage 2 to 4 findings

**Skipping (AC-9).** From any pose on the path, easing position, turn and tilt to the closing pose in
1 s clears everything (checked by hand on the two-rise path; the one rise runs between the same
ends, and the AC-7 test should cover it). Peaks about 65 units and 90 degrees a second from the
first pose. **`Opening.time` must not jump to the end:** `update` fires the thud when time crosses
the touch, and AC-16 wants none. Skip needs its own state. A press that skips must not reach the
game: the gate opens by event time, so a long-held gesture's `pointerup`, `click`, `keyup` or key
repeat can arrive after it opens (key repeats of a key held from before are already ignored,
`loadingScreen.ts:53`). The start press's own release events must not count as a skip.

**Glint and ink.** The column stands on the picture's middle line, right over the ring. Camera, light
and canal end are in line in plan, so an arc in that vertical plane draws as a straight drop: the
glint reads as an arc only by swinging sideways, along the canal's axis produced (32 to 39 degrees
off the line by seed), to the side away from the boat, joining the axis within about 16 of the end to
stay in the picture at 390x844 (half-width 10.8 degrees). An apex up to about H + 20 is in the picture
and clears hill and trees. Work the path out once per map.
**Ink:** 8 units from s = 6 to 14 reach 0.45 of the half-width at 390x844, seen at about 32 degrees
down; the ring covers its first 2. `SurveyGuide` draws an 8-unit line from the end on ring hover
(`HOVER_LINE`, `src/view/surveyGuide.ts:50,340-344`), with wash, banks, ticks and end bar
(`:593-675`): give the single stroke its own view, reusing `InkStrips` (`:84`, private: export it)
and `INK`. Nothing grows there (woodland keeps 16 from the lock, flowers 14, the village path 7). The
canal's end is s = 6, the last point of `map.stub`; the stub is pushed in at build
(`src/core/site.ts:42`). At 136 away haze takes about 15% of the land's colour; the light ignores
fog.

**Start menu.** `LoadingScreen.waitForStart` (`loadingScreen.ts:96-100`) is the placeholder ("Press to
start"); the menu replaces it. The gate stops propagation, so **listeners on a button in the page
never fire**: drive the menu from `filter`, or let its events through. `StartPress` (`:62-72`) starts
on a release **anywhere** and has no slide-off: the menu must hit-test the button and seal by
coordinates (a finger's `pointermove` keeps its first target). `#loading` already has
`touch-action: none` (`index.html`). `StartPress` does not check an event's time, so keep presses
delivered late from the map build from starting the game. Space and Enter start on `keydown`, as the
spec says. `Press` (`src/ui/press.ts`) has release and slide-off rules; `Pressable.name` is
`'ring' | 'seal'`. Seal: `src/view/sealShape.ts` is pure, so a 2D canvas can shade the stamp, as
`src/ui/undoButton.ts:90-105` draws parchment; colour `#92101c` (`waxSeal.ts:98`).

## Geometry

`src/core/mapgen.ts:309-318,443-452`, `src/core/groundShape.ts:46-71`.

- `s` is distance along the lock's axis from its centre, positive towards the stub; `d` sideways.
  `H` = 6 is water level and the flat ground round the lock. Heights are above H.
- Lock at (-50, a), dock at (50, b), a and b in [-10, 10]; map ±63.75. Stub heads 25.6 to 41.3
  degrees off +x. Dock is 100 to 102 from the lock, 30 to 37 degrees off the stub's heading, and the
  line from the dock through the canal's end (s = 6) lies 32 to 39 degrees off the canal's own.
- The supply canal reaches the map edge 15.2 to 18.3 behind the lock's centre.
- Lock (`src/view/structures.ts:35-70`): walls at d 1.7 to 2.2 (top 0.70) under beams at d 1.56 to
  2.34, top 0.84, s -2.45 to 2.45; posts top 1.14. Gates shut flat at s = 2.2, top rail face s = 2.05
  (`src/core/lockGates.ts`), 0.44 to 0.56 high.
- Boat: 9 long, half width 0.76, nothing above 1.24; at rest bow s = +2, stern -7
  (`src/core/boat.ts:4`). The dry cut runs to about s = 8.75 (sloped end); canal depth 1.
- Hill 6.5 high (sigma 9) midway. Light column 18 tall, radius 0.95 (`src/view/goal.ts:3-4`). Trees
  3.3 to 5.6 (`src/view/trees.ts:36-39`).
- Field of view 45 (`src/view/cameraRig.ts:6`); horizontal half-angle 33.5 degrees at 16:10, 14.1 at
  402x664, 10.8 at 390x844.
- **Closing view** (`openingCamera.ts:127-161`): 30 up, 40 behind the end on the light's line, tilt
  25; turns aside only as far as the boat needs (not at 16:10 or 402x664, under 3 degrees at
  390x844; `MOST_ASIDE` 5, `INSIDE` 0.92). The eye is about 20 beyond the map's edge.

## Conflicts

1. **The thud is not the only sound with the present gates:** the lap LFO leaks soft lapping from the
   moment audio starts (`audio.ts:61-66`). Only `windGate` is gated, and `setCanal` opens it every
   frame (`:74`). The leak is also drift in play from [audio](../systems/audio.md) ("soft lapping
   while the canal is full"). AC-21's test should check the chain, not only the gain values.
2. **The code is still the old spec:** two rises with a near-pause, `floatUp`/`floatBack`,
   `creakDelay`, water and creaks (Build notes).
3. **`code:`** lacks `cargoBoat.ts` (rock), `goal.ts` (export) and `world.ts` (staged boat), which
   stage 1 touched. Not yet existing: `glint.ts`, `inkTrail.ts`, `startMenu.ts`, their tests and
   `e2e/opening.spec.ts`. Everything else in `code:` and `tests:` is on the stage 1 branch.
4. **Specs it changes:** look-and-feel AC-21 (input from the start of the fade, line 270), its
   "start button or menu" out of scope (line 385) and "fades ... to show the opening view" (138);
   audio.md's behaviour list; camera-and-controls has no automatic move but following; survey (a
   press while the camera comes down). Existing drift: survey.md names `tests/endPress.test.ts`
   (lines 268 to 293), which does not exist.

Nothing makes the amendment impossible, and no figure in it was found wrong.

## Already there

- **Built by stage 1 and unchanged by the amendment:** boat staging, drift back, rock and wake
  (`src/core/opening.ts`), the thud, the first view (laptop and upright), the closing view, the
  come-down with re-aim and still-press, `cameraRig` `standAt`/`takeOver`/`pose`, the ring's `fadeIn`
  (`src/view/canalEnd.ts`), `opening.play` off, the start press and loading gate, `__canalBoat`
  `opening`/`comingDown`.
- **Built by stage 1, now to change:** the two-rise path and its `beats.mid`, the two settings, the
  water, creaks and `creakDelay`, the sound gates.
- **Left:** the one rise, silence, skipping, once-per-load checks, the start menu, glint, ink trail,
  ring after the glint, studio sheets, the other specs' updates.
- Beneath it: loading parchment and `look.loadingFade`, the boat's waiting place, the supply canal,
  dry cut, gates, dock light, ring, seal shape and press rules.

## Seams

- `Game` did not change and should not: no `Activity`, undo change, build queue or `CLEARABLE_KINDS`.
- Units: `Opening` (timeline, pure), `OpeningCamera` (path), `ComeDown` (rig move and cancel latch);
  still to come `glint.ts`, `inkTrail.ts`, `src/ui/startMenu.ts`. `main.ts` is where growth goes
  (stage 1 added some 150 lines of wiring); keep skip behind `Opening`'s and `OpeningCamera`'s
  interfaces.
- `World.staged` is how `BoatView` and `BoatWaterView` are told where the opening has the boat.
- Config: `opening` group (`src/core/config.ts:441-464`), a panel row per key
  (`src/ui/panel.ts:174-196`, `tests/panel.test.ts`). Constants outside config: `THUD_PAUSE`,
  `DRIFT_BACK`, `DRIFT_ON`, `TOUCH_SPEED`, `ROCK_TIME`, `ROCK_PERIOD` (`opening.ts:9-19`),
  `MID_TILT`, `INSIDE`, `MOST_ASIDE`, `UPRIGHT` (`openingCamera.ts:11-26`), and the rise's 0.65 and
  0.25. The spec names no setting for the skip's "about a second".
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
  preview, paper cut-outs) under a still cursor or finger. Check on a phone (AC-15).
- The first shot's moving boat redraws shadows (`src/view/shadowPace.ts`). Behind the menu the game
  renders every frame under an opaque page.
- `OpeningCamera.forShape` keys its cache with `JSON.stringify` every call
  (`openingCamera.ts:95-101`): small, but per frame.
- SwiftShader: keep `play` off except in the opening's own e2e and QA scenario; frame time is capped
  (`src/core/clock.ts:7`), so e2e steps should not rely on wall time.

## Build notes

- **The build must start from stage 1's code** on `origin/claude/confident-bohr-9dcrj7` (0697028),
  while the adopted spec is on `adopt-opening` (ae18a0e). They fork at 2cf6b7d. `adopt-opening` adds
  one commit (the spec, the storyboard, this file). The stage 1 branch adds eight (code, tests, e2e,
  qa, CHANGELOG, this file, and two lines of the spec's `code:`/`tests:`). Both changed
  `specs/audits/opening.md`, which will conflict: take this one. Both changed
  `specs/systems/opening.md`, but the branch's two lines are already in the adopted text, which is
  the one to keep. No code file changed on both. No merge was tried.
- **Order:** the changes to the rise and sound; then skip and once-per-load, the start menu, glint,
  ink trail and ring. **No pause for AC-20** (the owner has judged every part). **The AC-14 studio
  sheet pause still stands**, and AC-15's playtest.
- **Delete or change for the removed water, creaks and `creakDelay`:**
  - `src/core/opening.ts`: `creak` in `OpeningBeats` and `openingBeats` (`:21,47`), `OpeningSound`
    (`:72-76`), `get sound` (`:150-157`).
  - `src/core/config.ts` `creakDelay` (`:264,445`); `src/ui/panel.ts:179`.
  - `src/ui/audio.ts`: the `OpeningSound` import, `setOpening` (`:83-96`), `setBoat`'s `near` (the
    26 times loudness). `creak`, `creakAt` and `setBoat` stay for play.
  - `src/main.ts:827` and `:885`: the `setOpening` calls, for the ambience gate.
  - `tests/audio.test.ts:179-210` (keep the bump test); `tests/opening.test.ts:107-121` and
    `...opening.sound` in its `play()`; `tests/openingCamera.test.ts:145,156` ("after the creaks").
- **The wind hold-back is not simply deleted:** the wind must still be silent until play. What goes is
  its release at the rise (`wind: time >= beats.rise`); `windy`/`setWind`/`windGate` are replaced by
  the wider gate.
- **For `opening.rise`:** `config.ts:272-273,449-450`, `panel.ts:183-184`, `opening.ts:42-43`.
- **Tests for the rise and length:** `tests/openingCamera.test.ts:297-318` (near-pause) and
  `beats.mid` at `:176`; `tests/opening.test.ts:91-105` (10.5 to 11.5, `floatUp = floatBack = 0.5`).
- **AC-19 needs a test that fixes "in the picture".** The AC-5 test's point (bed 0.6 deep at
  s = 8.5, seen over the top rail) is by hand already visible in the still first shot on a laptop,
  near the top edge, which would make 3.5 s trivial. A bed 1 deep comes into sight about 0.5 s into
  the rise, leaving about 0.25 s to spare.
- The AC-7 test samples every third hull vertex, and rules for the lock, trees and houses; no bridge
  stands at load.
- **Saved settings override defaults** (`ConfigStore` stores the whole config). The new key `rise`
  avoids stale `floatUp`/`floatBack`; removed keys are ignored.
- The CHANGELOG line calls it a rough version to judge its pace: reword when it lands.
- AC-13's fingerprint and the full e2e run have not been done for stage 1 (the owner asked to leave
  them until the camera was final).
- `opening.play` off must leave today's page load exactly. `#fps` may stay (AC-12).
- `warmUp` uses `build()`'s camera (`main.ts` `build`); consider warming the first shot too.
- `e2e/loading.spec.ts` and the other e2e and QA runs set `opening: { play: false }`.
- Seen in the first shot, for the owner: the lock's stone flags stand proud of the ground.
- The rough build was shared with the owner as a private page, "Navigation: rough opening".
- A resize or rotation changes where the boat comes into view; the camera path does not depend on it.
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
- `specs/systems/survey.md` `0c18249f9e48` the survey spec it changes
- `.claude/hooks/adopt.py` `34cbf33adbcb` what adoption commits
