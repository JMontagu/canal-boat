# Audit findings: opening

- Spec: specs/systems/opening.md (draft), with specs/systems/opening-storyboard.svg (untracked)
- Date: 2027-01-01
- Commit: 0551d36e1dd925a7b945add9ef3c80f45f4b61d8

How the numbers were got: by hand from the code. The auditor may not run code, so nothing here was
measured from a generated map. Layout figures are bounds over every value the seed can take (lock
and dock z in [-10, 10], either hill side), so they hold for seeds 1 to 12. Figures that depend on
terrain noise or trees are **estimates**.

## Geometry

`src/core/mapgen.ts:359-372,420-453`, `src/core/groundShape.ts:46-71`.

- `s` is distance along the lock's axis from the lock's centre, positive towards the stub; `d` is
  sideways from the axis. `H` = 6 is the water level and the flat ground round the lock. Heights
  below are above H.
- Lock at (-50, a), dock at (50, b). The stub heads 25.6 to 41.3 degrees off +x. The dock is 100 to
  102 away, 30 to 37 degrees off the stub's heading.
- The supply canal reaches the map edge (x = -63.75) only 15.2 to 18.3 behind the lock's centre.
- **The lock** (`src/view/structures.ts:35-70`): walls at d 1.7 to 2.2 (top 0.70) under capping beams
  at d 1.56 to 2.34, top 0.84, s -2.45 to 2.45; iron posts at s -2, 0, 2 (top 1.14); stone flags out
  to d 3.5 (top 0.11).
- **The gates** at s = 2.2 are shut flat (no mitre). The two leaves meet on the axis. The foremost
  part is the **top rail**, face at s = 2.05, height 0.44 to 0.56; the upper iron strap is at 2.065,
  the planks at 2.09. Balance beams run outwards only, to d 5 at height 0.5 to 0.7. No sill stands
  above water. `GATES.along - GATES.half` is 2.05 (`src/core/lockGates.ts`).
- The supply canal's water meets stone at d of about 1.45; the coping is 0.2 high, out to d 2.05
  (`src/view/masonry.ts:26-31,80-84`).
- **The boat** (`src/view/cargoBoat.ts`; model scaled 1.5 long, 1.6 wide, floating 0.13 deep): 9
  long, half width 0.76. Gunwale 0.39 amidships, stem post 0.65 (its face at the bow distance),
  canvas 0.81 (2.8 to 5.2 behind the bow), cabin 0.92 (6 to 7.4 behind), mast 1.23 (1.8 behind).
  Nothing is higher than 1.24. Bob 0.03, roll 0.025, pitch 0.015 radians (`cargoBoat.ts:21`).
- At rest the bow is at s = +2, the stern at s = -7 (`src/core/boat.ts:4`). The canal end is at s = 6.
- The hill (6.5, sigma 9, noise about 2) is midway between lock and dock. The light's column is 18
  tall, radius 0.95, faded from 30% up (`src/view/goal.ts:3,29`). Trees are 3.3 to 5.6 tall
  (`src/view/trees.ts:36-39`).
- Vertical field of view 45 (`src/view/cameraRig.ts:28`). Horizontal 67 degrees at 16:10, 28 at
  402x664 (`src/bench/headless.ts:13`), 21.6 at 390x844.

## Verdicts

1. First shot (2 up, 7 short): **holds.** Gates and hull are seen over the lock's near beam.
2. Bump: **holds as a touch, wrong as a drift.** The top rail is only **0.05** ahead of the waiting
   bow. A drift back that small cannot be seen.
3. Boat's run: **holds on a laptop** (about 5 units in picture), **short upright** (2.5 to 3.5).
   Speeds are gentle.
4. Beat 5: **holds.** The cut's end is seen over gates and boat; the boat is cleared by 2 or more.
5. Rises: the second is **too fast** at 1.5 s (peak about 14 units a second).
6. AC-18 upright: **holds** with `floatBack` up to 1.75 s, with no time to spare.
7. Sound (AC-16, AC-21): **holds** for thud, timed creak and driving the lap loop. **The breeze
   would mask the water**, which is quiet and dull for the job.
8. Camera limits: **wrong for the first shot** (under `camera.minZoom`): the opening sets the pose
   itself.
9. Closing view (AC-6): **holds over bare land and most trees at 12**; a tall tree over the crest
   breaks it (Known limits allow for that).
10. AC-2, AC-5, AC-8, AC-17; dry cut, ink, glint: **hold.**
11. Boat before the weir: **partly holds.** Movable without touching `LockRun`; wake, creak and moving
    flag must be fed by the opening.
12. Loading screen: **holds, with rework.** The input gate would swallow the menu's own events.
13. Ring, undo scrap, hover; other page loads: **hold.**

## Camera and boat

### First shot (beats 2 to 4)

Camera at s = -4.8, d 2.95, height 2, turned 23 degrees in, pitch 33. The sight line to the water at
the gate's middle clears the near capping beam (1.06 against 0.84), and to the hull's side too (0.98).
(From water level it would not: the reason for the height.) The top edge of the picture is about 10.5
degrees below the horizon, so no sky or far land, and AC-2 holds. The gate stands 0.56 above water, so
it is a band about 4 degrees tall **at the top edge**, not in the middle. The dry cut is hidden behind
it. Nothing is within the near plane (0.5).

### The run and the bump (beats 3 and 4)

**In the picture:** the bow enters at about s = -2.9 to -3.3 on a laptop and -1.5 to -0.4 upright, and
touches at 2.05: about **5 units**, and **2.5 to 3.5**. In `opening.boatTime` 2.5 s:

|         | Run     | Average    | Peak, slowing evenly to 0.3 at the touch |
| ------- | ------- | ---------- | ---------------------------------------- |
| Laptop  | 5       | 2.0        | 3.6                                      |
| Upright | 2.5-3.5 | 1.0 to 1.4 | 1.7 to 2.5                               |

`boat.speed` is 3.5. Upright, only the bow and the forward sacks and barrels are in the picture before
the camera rises; the canvas shows little and the cabin never, on either. The boat need never pass
beyond the map's edge: a start with the bow at s = -5 is behind the camera and leaves the stern at -14.

**The touch.** The stem post meets the gate's top rail at bow s = 2.05 and nothing else (the strap is
0.015 further). Bob and pitch move the stem under 0.01 forward, so it can touch without passing in.
The hull's sides are 0.94 inside the walls.

**The drift back** from 2.05 to 2.0 is 0.05: seen at 26 degrees to its line from 7.6 away, about 0.16
degrees, some 3 pixels. To read as a bump the boat must **recoil about 0.8** (to s = 1.2, about 3
degrees or 50 pixels) and ease back up to 2.0 over a second or so. The resting place cannot move:
`LockRun` uses `LOCK_BOW` (AC-13).

### The two rises (beats 5 and 6)

From beat 5 the view straightens to the axis (yaw 23 to 0, peak about 23 degrees a second). Peaks are
1.5 times the average (smoothstep).

| Rise, as the spec places it     | Distance | Time | Average | Peak   |
| ------------------------------- | -------- | ---- | ------- | ------ |
| 1: to 7 up, 12 short (s = -9.8) | 7.7      | 1.5  | 5.1     | 7.7    |
| 2: to 12 up, 25 short (s = -23) | 13.9     | 1.5  | 9.3     | **14** |

The second is nearly twice as fast as the first: not floating. Balanced instead: **beat 5 at 7 up, 15
short** (s = -12.8), and **`floatBack` 1.75 s**: rise 1 is 9.9 units (peak 9.9), rise 2 is 11.2 (peak
9.6). Laptop: the camera stops at 7.75, glint 8.25, ring lit 11.25.

**Beat 5's view.** From 7 up the sight line over the gate's top rail reaches the cut's bed at s = 5 to
6 (12 or 15 short) and its sloped end (s 7.25 to 8.75): **the end is seen**. The boat is under that
line (mast 1.23 against 1.7). At 12 short the stern (s -4.9 back) drops below the picture; at 15 short
the boat shows nearly whole.

**Clearance (AC-7).** On a straight line from the first pose to either beat 5 pose the camera is never
under about 2 from the boat, and it moves away from the lock.

### The phone's turn to the light

The dock is 24 to 31 degrees off-axis and half the view is 10.8: turn about 17 to 20 degrees, hold 1 s,
turn back. At 0.75 s each way that is 27 degrees a second, peak 40. With `floatBack` 1.75: turn out 7.0
to 7.75 (during the end of the rise), hold to 8.75 at full height (AC-6), back to 9.5, glint 10.0 to
12.0, ring lit **13.0**. It just fits AC-18. `floatBack` 2 s gives 13.25.

### Closing view

- At 12 up, pitch about 19 (rig distance about 37): the column spans about 3 degrees either side of
  the horizon, so pitch must be at most about 19.5 to 22. The stern is in frame only from s = -20 or
  further back, after the glide: beats 6 and 7 at about -23 and beat 8 at -20, as the spec has them.
- On a laptop the dock is 24 to 31 degrees off-axis and the ring straight ahead: both fit with the
  view turned about 15 degrees. The 3-unit glide changes the column's visible height by under 0.1.
- At s = -20 to -24 the camera is 1 to 7 beyond the map's edge: harmless (above every tree; only the
  target is clamped, `cameraRig.ts:131-135`; today's view stands at s = -27). The edge behind does not
  show on 16:10 or a phone. The far sheet and a strip of sky show (Known limits).
- **Column and land:** from h above water, the point y is seen over an obstacle T at share f of the
  way (about 0.57) only if `y > h - (h - T) / f`. Half hidden is y = 9.

| Obstacle T                        | Lowest visible y, h = 12 | h = 16     |
| --------------------------------- | ------------------------ | ---------- |
| 6.5 (plain hill)                  | 2 (11%)                  | 0          |
| 8.5 (hill, noise high)            | 5.6 (31%)                | 2.4        |
| 10.5 (hill and a 4 tree)          | 9.3 (52%)                | 6 (33%)    |
| 11.6 (hill 6 and the 5.6 tree)    | 11.3 (63%)               | 8 (44%)    |
| 14 (noise high and the tall tree) | 15.6 (87%)               | 12.4 (69%) |

Woodland stands on the hill (on a 3-unit grid, chance 0.1 to 0.3 a cell on the summit, up to 0.7 on
the flanks, `mapgen.ts:199-235`), and one crown is as wide as the column looks. Some seeds will
probably need 16.

**Today's opening view** (`src/main.ts:158-163`): target `lock + dir * 12` at H, polar 1.0, distance
46; 24.9 up, at s = -27, pitched 33 down. It shows only the column's foot on a laptop, none upright.

## Sound

- `creak` (a sawtooth through a band-pass) and `clack` (a noise knock) are private
  (`src/ui/audio.ts`). `setCanal` (`:66-77`) creaks only while "moving", at random 1.2 to 3.6 s
  intervals, and turns on the hull's hush too.
- **Creaks can be timed.** A new public method plays one `creak` now; the timeline calls it at
  `opening.creakDelay` (0.8 s), exact to a frame. Have it set `creakAt`, so that `setCanal` does not
  creak again at once when the boat starts to move at 1.5 s.
- **Water: the lap loop can be driven with no canal.** `setCanal(false, true, false)` raises `lapGain`
  to 0.05 with a 0.5 s time constant (`:49-59,71`); 80% there by 0.8 s. `main.ts:715` calls it every
  frame with the weir's state, so the opening must replace that call. Start the fade out as the ring
  starts to light (or on a skip): it takes about 1.5 s. The lap's wobble (0.02) is always connected,
  so today's canal is faintly audible with the weir shut: "faded away" (AC-21) means back to that.
- **It is a dull lapping** (noise under 420 Hz with a slow swell), and quiet. By estimate, a phone
  speaker barely carries it; judge by ear. Raising it for the opening, or adding some of the brighter
  filling loop (`fillGain`, 1100 Hz), would help.
- **The breeze masks it.** `start()` (`:32-45`) brings in the wind at once at gain 0.11 (gusting 0.04
  to 0.18) over the same low band, by estimate about 10 dB louder than the lap. For water "alone",
  hold the wind down and fade it in later (say at beat 5). Its gust wobble is added to the gain, so
  route both through one more gain node.
- **iOS Safari:** a context created and resumed inside the releasing `pointerup`/`touchend` unlocks;
  it starts within some tens of milliseconds, well inside a 0.6 s fade, and its clock waits until it
  runs. For Space and Enter, call `start()` on `keydown`: `keyup` is not a user activation. Starting at
  the press on any input would sound the wind before release, and on a slide-off, unless the master
  gain is held at 0 until release. The ringer switch silences Web Audio on an iPhone.
- **Thud:** no method fits as it is. `weirGate` ends in a low knock (sine 78 to 34 Hz plus
  `clack(420)`), and `blocked()` is a soft sine 110 to 60 that the player knows as "you can't". A new
  `bump()` in the knock's recipe, softer and without `blocked()`'s pitch, does it. Fire it once from
  the timeline at the touch; a skip before then sounds none (AC-16).
- `tests/audio.test.ts` exists: add it to `tests:`.

## Dry cut, ink, glint

- `map.stub` is pushed into the canal at build (`src/core/site.ts:58`), s = 3 to 6, cut 1 deep with a
  sloped end to about s = 8.75. The light enters only later than beat 5, when pitch falls under about
  20 and the view turns to the dock: AC-5 holds.
- **Ink:** `SurveyGuide` already draws a straight 8-unit line from the canal end on ring hover
  (`HOVER_LINE`, `src/view/surveyGuide.ts:50,340-344`), but with wash, banks, ticks and end bar
  (`:593-675`). The single stroke gets its own view, reusing `InkStrips` (`:84`, private: export it)
  and `INK`. Nothing is in its way from s = 6 to 14: woodland keeps 16 from the lock
  (`mapgen.ts:199-228`), flower patch centres 14, the village path 7 from the lock and 2.5 from the
  route (`src/core/villagePath.ts:64,120`). From the closing view the ring covers its first 2.
- **Glint:** an arc with an apex about H + 14 over the hill clears hill and trees. Work out apex and
  start per map and pose, once. It must curve to come down along the stub's heading.

## Boat before the weir opens

Position is `lockRun.boat.s` (`LOCK_BOW` = 2), read by `BoatView.place` through `lockRun.boatPose()`
(`src/view/boatView.ts:29-46`). `lockRun.poseAt(bow)` is public and pure without a snapshot
(`src/core/lockRun.ts:253-258`), and `pointAt` runs straight back without limit (`:229-232`), so the
view can take the opening's bow distance and touch no state.

- Bob and roll work (`cargoBoat.ts:558-563`); rudder 0 (`lockRun.ts:290`); the waterline band draws
  from the pose (`src/view/boatWaterView.ts:24-55`).
- **Wake does not work:** `LockRun.update` resets the trail while `s <= 2` (`lockRun.ts:165`) and
  `sternPath` reaches back only to `LOCK_BOW` (`:261-264`). The opening needs its own `WakeTrail` and
  call to `sternPath` (`src/core/wake.ts:23`). It does not depend on speed (rises in 0.8 s, dies in
  1.6, `src/core/wakeTrail.ts:1-26`); "moving" should be false during the recoil. Bank ripples need a
  water profile and stay empty.
- `main.ts:715-719` passes "moving" to the audio only while the weir is open.

## Loading screen

`index.html:25-43,179` is `#loading` (z 100, "Loading...", `role="status"`). `main.run`
(`main.ts:762-782`) fades it after the first frame: the menu goes there. `LoadingScreen`'s `InputGate`
(`src/ui/loadingScreen.ts:33-91`) listens on the window in capture and calls
`stopImmediatePropagation`, so **listeners on a button in the page never fire**: drive the menu from
the filter, or let its events through. `AudioEngine.start()` (`audio.ts:15`) must run inside the
releasing gesture (on touch `pointerdown` does not count). `WaxSeal` is a Three mesh, but
`src/view/sealShape.ts` is pure, so a 2D canvas can shade the same stamp, as the undo button draws its
parchment (`src/ui/undoButton.ts:90-105`); colour `#92101c` (`waxSeal.ts:98`). `Press`
(`src/ui/press.ts:49-82`) has the release and slide-off rules; `Pressable.name` is typed
`'ring' | 'seal'`.

## Ring, undo scrap, hover, other page loads

- Ring: `ringLook()` (`main.ts:324-339`) gives `shown: endUsable(game)`, true from the start. Add "the
  opening has reached the ring" and this once's fade time (`canalEnd.ts:132-150`).
- Undo scrap is `hidden` with nothing to undo (`undoButton.ts:19-26`). Hover and aim come only from
  `pointermove` (`main.ts:420-447`), so gating input covers them. Also gate wheel, `keydown`, the held
  arrows and Q/E, the panel.
- `ConfigStore` merges saved keys over defaults (`config.ts:444-455`): add `opening: { play: false }`
  to the existing `addInitScript` calls (`e2e/sandbox.spec.ts:21,322` and `openingView`,
  `e2e/loading.spec.ts:51`, `qa/playthrough.spec.ts:704,930,1005`). Bench uses defaults
  (`main.ts:39-40`), so `run()` must keep its bench branch ahead of the menu (`main.ts:764`). Studio
  has no loading screen. `loading.spec.ts:97` expects `#loading` to read "Loading...".

## Conflicts

1. **"Drifts back ... a very small way"** (0.05) cannot be seen.
2. **Beats 5 and 6 at 1.5 s each:** the second rise is nearly twice the first's speed.
3. **"Gates near the middle of the picture"** against the tilt of 33: they are centred left to right,
   at the top edge.
4. **Tuning** has no keys for beat 5's position (how far short, how high), which the pause at AC-20
   is likely to change.
5. **Specs it changes:** look-and-feel AC-21 (input from the start of the fade, line 270), its "no start
   button" (line 385) and "fades to the opening view" (137-138); camera-and-controls has no automatic
   move but following. survey AC-21 names `tests/endPress.test.ts`, which does not exist
   (`tests/press.test.ts` does): existing drift.
6. **"First press of the ring":** the drift starts on release (`press.ts:25-35`); on touch the land
   moves under a finger that may be aiming.
7. **Water "alone at first"** against the breeze, which `start()` brings in with the sound.

## Already there

- Loading parchment, its fade and `look.loadingFade`; input made while loading is dropped, keys held
  included (`loadingScreen.ts:33-58`).
- The boat waits with its bow where AC-3 says; bob, roll and waterline band.
- A straight, full, stone-lined supply canal; the dry cut; shut gates; the dock light
  (`surveyGuide.ts:163,453`); the ring's glow and fade.
- Creak, knock and low thud recipes (`audio.ts`).
- The seal's press rules and stamp shape. No undo scrap; `game.focus` null with the weir shut.
- An 8-unit ink line from the canal end (hover). Today's view as a pose (`main.ts:158-163`).

## Seams

- **No `Game` growth, no `Activity`** (it would live in `Game`, steer `focus` and risk AC-13). No undo
  changes, build queue or `CLEARABLE_KINDS`.
- Units, as the spec's `code:` list has them: `src/core/opening.ts` (pure timeline, bow distance,
  bump and rock, sound cues, glint progress), `src/view/openingCamera.ts` (poses from map, settings and
  aspect; drift; told when the player moves the camera or opens the weir), `glint.ts`, `inkTrail.ts`,
  `src/ui/startMenu.ts`.
- `lock.nudge()` (`structures.ts`) shakes the whole lock: not for the bump, as the gates don't give.
- `cameraRig.ts` needs a way to set position and look-at **outside its limits** and without `apply()`'s
  frame-rate-dependent easing of `target.y` by 0.2 per call (`cameraRig.ts:137-148`). At handover the
  pose must be one the rig reproduces (AC-4): target on `surfaceAt`, distance and tilt inside limits.
- Config: new `opening` group with a panel row for each key (`tests/panel.test.ts:21`).
- Started only from `run()`, never `build()` (`main.ts:134`): AC-11.
- The spec's `code:` list is complete; `tests:` should add `tests/audio.test.ts`.

## Look-dev

- Start menu, rest and pressed, laptop and phone: a DOM subject like `undo-button`
  (`src/studio/subjects.ts:244`). Glint and ink trail: a new subject (`canal-end` at `:391`).
- The first shot is closer than the lock and boat have been seen (about 5 to 8 units): judge at AC-20.

## Performance risks

- Menu, one glint, one ink mesh: negligible. Work out glint path and clearances once.
- The closing view sees across the map: many grass tiles and trees, the sheet, sky, and `grass.thin`
  running as the eye moves (`src/view/grass.ts:189`). Worth a bench view of that pose.
- Close up: grass, lock and boat fill the first shot (overdraw). The moving boat redraws shadows
  (`src/view/shadowPace.ts`).
- Behind the menu the game renders every frame under an opaque page.
- SwiftShader: keep `play` off except in the opening's e2e and one QA scenario; frame time is capped at
  0.5 s (`src/core/clock.ts:7`).

## Build notes

- **At AC-20's rough version, measure first:** a test over seeds 1 to 12 that ray-marches from the
  camera to the gates, boat and column against the lock boxes, `surfaceAt` and trees. Settle positions
  and `endHeight` from it.
- **A press that skips must not reach the game:** swallow the whole gesture (`pointerup`, `click`,
  `contextmenu`, `keyup`, key repeats; see `loadingScreen.ts:35-56`). The menu's own release must not
  count as a skip.
- **Storyboard commit:** `.claude/hooks/adopt.py` commits everything changed under `specs/`
  (`git add -A -- specs`, line 252; stash `--include-untracked`, line 100), so the SVG and the
  `specs/README.md` index row (set to `adopted`, lines 173-182) go in. Its Prettier pass cannot parse
  the SVG and ignores that (line 185).
- `opening.play` off must leave today's page load exactly.
- AC-2: boat at its start (behind the camera) and ring at `amount` 0 when the menu begins to fade.
- `warmUp` uses `build()`'s camera (`main.ts:165`); warm the first shot too.
- A resize or rotation during the opening changes the aspect the poses come from.
- `#fps` may stay (AC-12); `#banner` is at opacity 0.

## Code map

- `src/main.ts` `5e6e1de9ef15` wiring: build, input, ring and seal looks, frame loop, run
- `src/boot.ts` `17271b6edde8` starts the game after the loading screen is drawn
- `index.html` `97a1bcd73934` the loading screen, fps, banner, styles
- `src/ui/loadingScreen.ts` `86c8a1e34d55` input gate and fade
- `src/ui/audio.ts` `8466631510b9` synthesized sound, start, creaks, knocks
- `src/ui/press.ts` `fce4034b2d5d` press and release rules
- `src/ui/undoButton.ts` `88b0d346f546` the undo scrap, DOM canvas precedent
- `src/ui/panel.ts` `d59438003ff0` tuning panel schema
- `src/core/config.ts` `1885cdf08429` settings and storage
- `src/core/mapgen.ts` `7e765e52e526` lock, dock, canals, trees, flowers
- `src/core/groundShape.ts` `c0ba7c0690e6` the hill and flat pads
- `src/core/boat.ts` `e953b3dd5eb1` where the boat waits
- `src/core/lockRun.ts` `e26524f8a32c` pose, stern path, trail
- `src/core/boatPose.ts` `9241e4558189` hull pose on a track
- `src/core/wake.ts` `b234f8055c41` stern path
- `src/core/wakeTrail.ts` `34482f915465` wake strength over time
- `src/core/waterArea.ts` `5a7d137e9e90` water the wake is clipped to
- `src/core/lockGates.ts` `af2c41088183` gate measurements
- `src/core/game.ts` `52055f9fc845` focus, survey, weir, update
- `src/core/site.ts` `ac094b847a12` pushes the stub into the canal
- `src/core/activity.ts` `c359855f601e` the Activity seam
- `src/core/villagePath.ts` `f8fec6d1d476` keeps the path off the supply canal
- `src/core/nature.ts` `e36447e7c1fb` tree parameters
- `src/core/clock.ts` `6810dfda7ea1` frame time caps
- `src/view/cameraRig.ts` `c858241c4c7a` camera limits and following
- `src/view/boatView.ts` `78c9ab6b0473` places the boat
- `src/view/boatWaterView.ts` `d812e73baba0` wake and waterline
- `src/view/cargoBoat.ts` `d61bf30af77a` boat model and its heights, bob
- `src/view/goal.ts` `ea7209fedc5a` the dock light
- `src/view/canalEnd.ts` `4323e7494c9e` the ring
- `src/view/waxSeal.ts` `01cd706bb5cb` the seal mesh
- `src/view/sealShape.ts` `60cfbea4ffea` the stamp's shape, pure
- `src/view/structures.ts` `fa1a5cfdac2f` the lock and gates
- `src/view/masonry.ts` `c9d11007a718` stone banks
- `src/view/trees.ts` `c4f5a8433c4b` tree height
- `src/view/world.ts` `fcf3c0b69848` views and hover
- `src/view/guideState.ts` `0b2a467544fe` what the guide shows
- `src/view/surveyGuide.ts` `7414037d47f9` owns the dock light and the ink strokes
- `src/studio/subjects.ts` `6d9276307a0f` studio subjects
- `src/bench/request.ts` `b751d8c56af2` bench address
- `e2e/loading.spec.ts` `229a4d27bbff` loading screen tests
- `e2e/sandbox.spec.ts` `0c36d44c87c5` full run
- `qa/playthrough.spec.ts` `47d3bfff4f3d` QA playthrough
- `qa/studio.spec.ts` `83ddd7999b27` studio sheets
- `tests/panel.test.ts` `d66fbc94a880` every setting needs a control
- `tests/loadingScreen.test.ts` `8b44d9f6e66f` input gate tests
- `tests/audio.test.ts` `eac347691660` sound engine tests
- `.claude/hooks/adopt.py` `34cbf33adbcb` what adoption commits
