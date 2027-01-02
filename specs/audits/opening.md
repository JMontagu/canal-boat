# Audit findings: opening

- Spec: specs/systems/opening.md (adopted, amended 2027-01-02, with
  specs/systems/opening-storyboard.svg; `adopt-opening` ae18a0e, PR 176)
- Date: 2027-01-02, brought up to date by stage 1 of the build the same day
- Commit: audited at 069702810a0021db5b1d07a26246524b4a3be3d7 (stage 1's first code, on
  `origin/claude/confident-bohr-9dcrj7`); that code is now in the stack, on `opening-rise`

Line numbers are of the audited commit, and have moved a little in `opening.ts`, `openingCamera.ts`,
`audio.ts`, `config.ts`, `panel.ts` and `main.ts`. "Measured" means by a build session, "by hand"
means worked out from the code.

## Verdicts

1. **One 4.25 s rise, one peak of about 18, past (7 up, 17 short) and over the gates, AC-5 and AC-7:
   built and tested** on seeds 1 to 12 at 16:10, 402x664 and 390x844 (`tests/openingCamera.test.ts`).
   By hand the eye comes no closer than about 4 to the point (17 short, 7 up): abreast of it, it is
   about 10 up and 4 to 5 to one side, so not quite "over the canal".
2. **Dry cut in the picture 3.5 s of the rise (AC-19): built and tested,** against the ground as it
   is dug. The cut's end slopes from 1 deep at s = 7 to nothing at s = 9 and faces the camera.
   Measured over the gates' top rail: at s = 8.5 the whole rise at 16:10 and 402x664 and 3.75 s at
   390x844 (at s = 8, 3.93 s). The flat bed nearer the gates shows for less: 3.1 s at s = 7, 2.4 s
   at s = 5.
3. **Times (AC-18): holds.** With a 4.25 s rise: boat in at 1.5, thud 4.0, rise 4.5 to 8.75, glint
   9.25 to 11.25, ring lit 12.25 (`src/core/opening.ts:37-48`). The boat's drift back and easing
   forward end at 7.2, before the camera; its rock goes on to 10.0, which AC-8 allows. The clock is
   0 at the start press (`src/main.ts:882-891`) and `done` at `lit` (`opening.ts:137`).
4. **Silent until play (AC-21): built,** the clause about a skip apart (Sound).
5. **Coming down (AC-10, AC-22): holds, built** (`src/view/comeDown.ts`, `opening.comeDown` 2.5),
   with unit tests and AC-22's e2e steps (`e2e/opening.spec.ts`).
6. **Closing view (AC-6): holds, built and tested** (`openingCamera.ts:127-161`,
   `tests/openingCamera.test.ts`). At most 0.08 of the column hidden, measured. The new rise does
   not change the view.
7. **Glint arc and ink (AC-8, AC-17): holds by hand; nothing is built or measured.** On a 390x844
   phone the sideways swing has little room (Stage 2 to 4 findings).
8. **Skipping (AC-9): built and tested. Start menu presses (AC-1): hold by hand,** if the menu is
   driven from the loading screen's filter.

## The one rise (built)

`OpeningCamera.shotAt`: `u` runs 0 to 1 from `beats.rise` to `beats.up` (`opening.rise` long), and each
part of the framing (s, d, h, turn, tilt) is `mix(first, middle, ease(u / 0.65))` carried on by
`(closing - middle) * ease((u - 0.25) / 0.75)` (`OVER_GATES_BY`, `ONWARD_FROM`). Height and tilt stay
monotonic. Eye travel is about 35 units.

## Upright

`OpeningCamera.first` (`openingCamera.ts:104-116`), constants `UPRIGHT = { from: 1.2, by: 0.7,
aside: 0.2, turn: 5 }` (`:26`). `upright` eases 0 to 1 as the aspect falls from 1.2 to 0.7; the
distance from the water's edge eases from `startAside` (1.5) to `min(startAside, 0.2)`; the turn is
`atan2(d, startBack)` (aim at the gates' middle) plus 5 degrees. In absolute terms the upright view
is turned about 20 degrees against a laptop's 24 (by hand). Tested:
`tests/openingCamera.test.ts:136`. The constants are not in config.

## Sound

- **Built:** the wind, filling, lapping and the boat's hush all pass through one gain, `ambience`,
  after their own (so the lapping's wobble is shut off too). `AudioEngine.setAmbience(heard)` opens
  and shuts it; `bump` and the one-shots go straight to `master`. `tests/audio.test.ts` follows the
  connections, not only the gains.
- `main.ts` `advance` calls `setAmbience(!opening)` every frame, so the first frame, under the
  loading page, shuts it before the press wakes the sound. It opens over about 2 s (0.8 s constant).
- **"Play begins"** is `playOpening` seeing `done`: `opening = null` and `loading.open()` lets input
  through. A skip that ends the opening the same way needs nothing more for the sound.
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

**Skipping (AC-9), built.** `Opening.skip()` starts a second clock; `skipped` eases 0 to 1 over
`SKIP_TIME` (1 s). The film and the boat go on along their paths and are blended over to their ends by
it (`shotAt(t, aspect, skipped)`), so nothing stops short. Measured from every half second on seeds 1
to 12: under 95 units and 126 degrees a second, clear of everything and over 1 from the boat. The
thud doesn't fire once skipped. **The ring fades in from the press itself** (the spec's "at once"),
and play begins when the move ends. The boat's wake dies away after the handover
(`BoatWaterView.left`). `isSkip` (`loadingScreen.ts`) takes `pointerdown` and `keydown` only, made
after the press that started it; the game ignores the rest of a gesture it never saw begin (e2e). The
glint and ink must not show once `skipped > 0` or the skip has begun: give `Opening` a getter for them
as `ring` has.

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

1. **Settled in stage 1:** the lapping's wobble leaked past its gain; it now passes the ambience gate.
   That it also leaks in play while the canal is empty is older drift from
   [audio](../systems/audio.md), left alone.
2. **Settled in stage 1:** the code now has the adopted spec's one rise and silence.
3. **`code:`** lacks `cargoBoat.ts` (rock), `goal.ts` (export) and `world.ts` (staged boat), which
   stage 1 touched. Not yet existing: `glint.ts`, `inkTrail.ts`, `startMenu.ts` and their tests.
4. **Specs it changes:** look-and-feel AC-21 (input from the start of the fade, line 270), its
   "start button or menu" out of scope (line 385) and "fades ... to show the opening view" (138);
   audio.md's behaviour list; camera-and-controls has no automatic move but following; survey (a
   press while the camera comes down). Existing drift: survey.md names `tests/endPress.test.ts`
   (lines 268 to 293), which does not exist.

Nothing makes the amendment impossible, and no figure in it was found wrong.

## Already there

- **Built by stage 1:** boat staging, drift back, rock and wake (`src/core/opening.ts`), the thud, the
  silence round it, the first view (laptop and upright), the one rise, the closing view, the
  come-down with re-aim and still-press, `cameraRig` `standAt`/`takeOver`/`pose`, the ring's `fadeIn`
  (`src/view/canalEnd.ts`), `opening.play` off, the start press and loading gate, `__canalBoat`
  `opening`/`comingDown`/`surveyEnd`.
- **Built by stage 2:** skipping, once per page load, no trace in the game.
- **Left:** the start menu, glint, ink trail, ring after the glint,
  studio sheets, the other specs' updates.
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
  `MID_TILT`, `OVER_GATES_BY`, `ONWARD_FROM`, `INSIDE`, `MOST_ASIDE`, `UPRIGHT`
  (`openingCamera.ts`). The spec names no setting for the skip's "about a second".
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

- **Order:** the start menu, glint, ink trail and ring. **No pause for
  AC-20** (the owner has judged every part). **The AC-14 studio sheet pause still stands**, and
  AC-15's playtest.
- The AC-7 test samples every third hull vertex, and rules for the lock, trees and houses; no bridge
  stands at load.
- **Saved settings override defaults** (`ConfigStore` stores the whole config); removed keys are
  ignored.
- AC-13: the fingerprint is the same as `adopt-opening`'s (`cmp`) after stages 1 and 2, and
  `tests/openingTrace.test.ts` plays seeds 1 to 12 through after an opening, whole and skipped. Both
  use `tests/playRoute.ts`.
- **e2e failures not from the opening:** "look-and-feel AC-22: contours every 1, 0.75, 0.4" fail on and
  off on `adopt-opening` too: something that moves crosses one of the points they compare (two
  pictures without ink differ there).
- e2e: `e2e/opening.spec.ts` `begin` plays a hurried opening with a 40 s coming down, and
  `setTimeScale` hurries the opening too. It starts with Enter, and finds the start page by the word
  "start", which the start menu keeps ("Start game").
- `opening.play` off must leave today's page load exactly. `#fps` may stay (AC-12).
- `warmUp` uses `build()`'s camera (`main.ts` `build`); consider warming the first shot too.
- `e2e/loading.spec.ts` and the other e2e and QA runs set `opening: { play: false }`.
- Seen in the first shot, for the owner: the lock's stone flags stand proud of the ground.
- The rough build was shared with the owner as a private page, "Navigation: rough opening".
- A resize or rotation changes where the boat comes into view; the camera path does not depend on it.
- `.claude/hooks/adopt.py` commits everything changed under `specs/`, the SVG included.

## Stages

1. **The opening's film** (AC-3, 4, 7, 10, 18, 19, 20, 22; the unit tests of AC-2, 5, 6, 16, 21).
   **Finished**, on `opening-rise`: the rough version the owner judged (2027-01-02), then the one rise
   and the silence of the amended spec, and AC-22's e2e steps.
2. **Round the opening** (AC-9, 11, 13, 16, 21): skipping, once per page load, no trace.
   **Finished**, on `opening-skip`.
3. **Studio looks** (AC-14): start menu, glint and ink trail. **Finished**, on `opening-looks`. The
   owner approved them all (2027-01-02), the menu with a larger stamped seal centred above a paper slip.
4. **In the game** (AC-1, 8, 12, 15, 17, and the QA checks of AC-2, 5, 6): menu, glint and ink
   wired in, and the specs under "What this changes" updated. Not started.

What the next stages need to know:

- **The menu's button** is a paper slip (`src/ui/paperSlip.ts`), its words in an embedded cut of Libre
  Caslon Text holding only the letters of "Start game" (`src/ui/fonts`, with its licence). `StartMenu`
  also takes `hovered` (for a mouse only), which the loading screen must set, as its gate stops the
  page's own pointer events. Focus is followed by the button itself.
- `src/core/opening.ts` is the clock and all that goes by it; `OpeningCamera` the path. Both read the
  settings each time they are asked. `main.ts` `playOpening` joins them and hands over to the rig.
- **Not built:** the glint (its time is held empty).
- **The new views, not yet in the game:** `StartMenu` (`over(x, y)`, `pressed`, `release()`), which only
  shows what it is told. The page's fade and the opening's clock start `WAX_GOES` (0.4 s) after the
  release, so the opening lasts about 12.65 s from the press (AC-18 allows 12.75); `Glint` (`GlintLook`: `flown`, and `gone` as it turns into the ring); `InkTrail`
  (`drawn`, `shown`); `GlintPath.inked(u)` gives `drawn`. `src/studio/opening.ts` shows how they go
  together.
- **The glint's arc is settled by measuring** on seeds 1 to 12: `LED` 16 and `BEND` 0.0047 keep it
  within 0.87 of an upright phone's half-width and 0.48 clear of every tree. `LED` 24 leaves the
  picture on some seeds; `BEND` 0.0041 all but touches a tree.
- **Placeholder:** the loading page reads "Press to start" and any press starts
  (`LoadingScreen.waitForStart`). The start menu replaces it.
- **The owner's answers (2027-01-01 and 02):** keep the thud as it is; one slower rise of 4.25 s,
  chosen from playing two lengths; no sound but the thud, and recorded sounds only as a later spec; on
  an upright phone, the lock's wall at the edge of the first view, and the boat out of the picture
  for a moment half way up the rise is accepted; the coming down is right as built.
- The thud leaves the camera still for half a second more (`THUD_PAUSE`).
- Re-aiming replans the line every frame of the coming down: check its speed on a phone (AC-15).

## Code map

- `src/main.ts` `f7b1bb9f917c` wiring: build, input, aim, opening staging, sound, frame loop, run
- `src/boot.ts` `17271b6edde8` starts the game after the loading screen is drawn
- `index.html` `97a1bcd73934` the loading screen, fps, banner, styles
- `src/core/opening.ts` `1af5d290dce8` the opening's clock and boat
- `src/view/openingCamera.ts` `6a221ac46442` the camera's path
- `src/view/comeDown.ts` `dd6ddffa5d69` gameplay view and the come-down
- `src/ui/loadingScreen.ts` `5353617dbd1a` input gate, start press and fade
- `src/ui/audio.ts` `75f244aa7754` synthesized sound, ambience loops, thud
- `src/ui/touchInput.ts` `0ad1d900c424` touch aiming, re-aim, presses
- `src/ui/press.ts` `dd002e37d772` press and release rules
- `src/ui/undoButton.ts` `88b0d346f546` the undo scrap, DOM canvas precedent
- `src/ui/panel.ts` `7cf5dbb3fc32` tuning panel schema
- `src/core/config.ts` `0d0cfca3e400` settings and storage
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
- `src/view/boatWaterView.ts` `b4527bd5a47e` wake and waterline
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
- `src/studio/subjects.ts` `b943b3bf18a7` studio subjects
- `src/view/glint.ts` `471fd2409107` the glint and its path
- `src/view/inkTrail.ts` `8a5ae7d922ec` the ink stroke
- `src/ui/startMenu.ts` `0fd363ca331c` the button and seal on the loading page
- `src/ui/paperSlip.ts` `810bdb2b625a` the button's paper, border, ink and typeface
- `src/studio/opening.ts` `0c278e187174` their studio scenes
- `tests/glint.test.ts` `ed6e6d8ae75c` the glint's path, and the ink
- `tests/opening.test.ts` `301305823941` clock, boat, length
- `tests/openingCamera.test.ts` `33e2e9745249` the path's framing, clearance and speed
- `tests/openingTrace.test.ts` `cd66c104e8cf` no trace left in the game
- `tests/playRoute.ts` `f96fd059643a` the scripted play the fingerprint dumps
- `tests/comeDown.test.ts` `a429cc5e76bc` the come-down
- `tests/audio.test.ts` `221743f36ba7` sound engine tests
- `tests/loadingScreen.test.ts` `cbd27c9fff0c` input gate and start press
- `tests/panel.test.ts` `d66fbc94a880` every setting needs a control
- `e2e/loading.spec.ts` `5fc9dfad39ff` loading screen tests
- `e2e/opening.spec.ts` `671165c98320` the opening in the browser: AC-9, 11, 22
- `specs/systems/audio.md` `123a122f223b` the sound spec it changes
- `specs/systems/look-and-feel.md` `1aab7319fac8` the loading screen spec it changes
- `specs/systems/survey.md` `0c18249f9e48` the survey spec it changes
- `.claude/hooks/adopt.py` `34cbf33adbcb` what adoption commits
