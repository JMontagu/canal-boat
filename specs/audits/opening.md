# Audit findings: opening

- Spec: specs/systems/opening.md (adopted, then changed on 2027-01-01; the change and the redrawn
  specs/systems/opening-storyboard.svg were uncommitted on `adopt-opening` at this audit)
- Date: 2027-01-01
- Commit: aa605a1714b9b15333aa654f0b4b7077f592441a

## Two trees

Unless marked, every `path:line` and fingerprint is of the tree **before** the opening's code
(2cf6b7d). Anything marked **(rough)** is now in the code of this branch, stage 1 below. Fingerprints
are renewed when stage 1's PR is opened.

## Stages

1. **Rough moving version** (AC-3, 4, 7, 10, 18, 19, 22; the unit tests of AC-2, 5, 6, 16, 21; the
   AC-20 pause). **Built, waiting for the owner** to judge the rhythm again, first beats and sound
   included. Before its PR: the e2e step of AC-22, the fingerprint, `npm run e2e` and
   `npm run qa:play` (the owner asked on 2027-01-01 to leave the fingerprint and e2e until the
   camera is final), then tick its ACs.
2. **Round the opening** (AC-9, 11, 13, and the skip clauses of AC-16 and 21): skipping, once per
   page load, no trace. Not started.
3. **Studio looks** (AC-14): start menu, glint and ink trail. Not started; pauses for the owner.
4. **In the game** (AC-1, 8, 12, 15, 17, and the QA checks of AC-2, 5, 6): menu, glint and ink
   wired in, and the specs under "What this changes" updated. Not started.

What the next stage needs to know:

- `src/core/opening.ts` is the clock and all that goes by it; `OpeningCamera` the path. Both read the
  settings each time they are asked. `main.ts` `playOpening` joins them and hands over to the rig.
- **The closing view**, measured on seeds 1 to 12 at 16:10, 402x664 and 390x844: 30 up, 40 back, tilt
  25 holds the hull to 0.92 of the half-height and the light's top to 0.88. It turns aside only as
  far as the boat needs (`OpeningCamera.closing`): not at all at 16:10 or 402x664, under 3 degrees at
  390x844.
- **The owner at the pause (2027-01-01):** the view is good on its side; on an upright phone the lock
  wall stood mid-frame, and is now at its edge or past it (`UPRIGHT` in `openingCamera.ts`: nearer the water and
  turned 5 degrees further in). And: no pause part way up,
  but a slower, still fluid rise. They then played an experiment of it at two lengths and chose the
  slower. It changes AC-18, AC-19 and the storyboard's beat 5, so it goes through `/spec` first; the
  code here still has the near-pause. Nothing was said of the coming down.
- **The one rise, as chosen:** `floatUp` 2 and `floatBack` 2.25, 4.25 s in all, ring lit at 12.25.
  With `u` from 0 to 1 between `beats.rise` and `beats.up`, each part of the framing is
  `mix(first, middle, ease(u / 0.65)) + (closing - middle) * ease((u - 0.25) / 0.75)`, in place of
  the two eased moves in `OpeningCamera.shotAt`. **Measured** on seeds 1 to 12: one speed peak of 18
  units a second with no dip, the dry cut in view over the gates for at least 3.58 s and before the
  light, and AC-2 to AC-7's tests pass. Only the tests of the near-pause and of the 11.5 s limit
  fail. On an upright phone the boat leaves the picture for a moment half way up: the owner accepts
  that.
- **Sound: the owner wants no more synthesized sounds for the opening (2027-01-01).** They could hear
  the louder version, and the boat's sound is not good. Recorded sounds will be found later. This
  goes through `/spec` (AC-3, AC-16, AC-21). Until then the synthesized ones are still in the code:
  `setOpening`, `bump` and the wind gate in `src/ui/audio.ts`. Their cues (`Opening.sound`,
  `onBump`) are what recordings would hang on. The start press wakes the sound again on `touchend`
  and `click`, which recordings need too. An iPhone's ringer switch silences it all.
- **Coming down** is `src/view/comeDown.ts`, made when the opening ends and dropped by `build()`. In
  `main.ts`, `takeCamera` is what every camera control calls first, and `aimAgain` re-aims under a
  still cursor or finger. Presses made meanwhile use `pressedStill` (`press.ts`). A second mouse click
  in the same place on screen presses the seal although the land has moved (`stillThere`).
- Re-aiming replans the line every frame of the move: check its speed on a phone (AC-15).
- **Placeholder:** the loading page reads "Press to start" and any press starts
  (`LoadingScreen.waitForStart`). The start menu replaces it.
- **Not built:** skipping (all input is swallowed until the opening ends) and the glint (its time is
  held empty).
- The thud leaves the camera still for half a second more (`THUD_PAUSE`).
- For the owner at the pause, seen in the first shot: the lock's stone flags stand proud of the
  ground.
- The playable build is shared with the owner as a private page, "Navigation: rough opening".

## Geometry

`src/core/mapgen.ts:309-318,443-452`, `src/core/groundShape.ts:46-71`.

- `s` is distance along the lock's axis from the lock's centre, positive towards the stub; `d` is
  sideways from the axis. `H` = 6 is the water level and the flat ground round the lock. Heights
  are above H.
- Lock at (-50, a), dock at (50, b), a and b in [-10, 10]; the map is ±63.75. The stub heads 25.6 to
  41.3 degrees off +x, to either side. The dock is 100 to 102 from the lock, 30 to 37 degrees off
  the stub's heading.
- The canal's end is at s = 6. From it the dock is about 95 to 97 away, and **the line from the dock
  through the canal's end lies 32 to 39 degrees off the canal's own** (call it θ).
- The supply canal reaches the map edge only 15.2 to 18.3 behind the lock's centre.
- **The lock** (`src/view/structures.ts:35-70`): walls at d 1.7 to 2.2 (top 0.70) under capping beams
  at d 1.56 to 2.34, top 0.84, s -2.45 to 2.45; iron posts at s -2, 0, 2 (top 1.14).
- **The gates** at s = 2.2 are shut flat. Foremost is the top rail, face at s = 2.05 (`GATES.along -
GATES.half`, `src/core/lockGates.ts`), 0.44 to 0.56 high.
- **The boat** (`src/view/cargoBoat.ts`): 9 long, half width 0.76, nothing higher than 1.24. At rest
  bow s = +2, stern s = -7 (`src/core/boat.ts:4`).
- The hill (6.5, sigma 9, noise about 2) is midway between lock and dock. The light's column is 18
  tall, radius 0.95 (`src/view/goal.ts:3,132`). Trees are 3.3 to 5.6 tall (`src/view/trees.ts:36-39`)
  and woodland keeps 16 from the lock and 9 from the supply canal (`mapgen.ts:199-235`).
- Vertical field of view 45 (`src/view/cameraRig.ts:28`). Horizontal half-angle 33.5 degrees at
  16:10, 14.1 at 402x664, **10.8 at 390x844**.

## Verdicts

The seven assumptions of the changed spec:

1. **AC-6's column above the ring, with the whole boat, upright, at 30/40: holds.** Needs the view
   turned 1 to 3 degrees off the line at 390x844.
2. **Fast last rise: holds** for clearance and framing; it is fast (peak about 30 units a second).
3. **Skipping to that view in about a second: holds**, a straight eased move clears everything.
4. **Coming down with the player aiming (AC-10, AC-22): needs building; the code as it stands does not
   do it.** The line is only re-aimed when the pointer or finger moves, and a press on the ring or
   seal mid-move can fail.
5. **The gameplay view as end pose, and the closing view at handover: holds.**
6. **Glint and ink from the new pose: holds**, but the glint must swing sideways to read as an arc.
7. **AC-2, 5, 13, 16, 21: hold**, unaffected (the skip clauses of 16 and 21 are still to build).

Still standing from the first audit: the first shot (2 up, 7 short) sees gates and hull over the
near beam; the bow touches only the gate's top rail; sound works by driving the lap loop with no
canal, a timed creak and a new thud; the boat can be moved without touching `LockRun`; the loading
screen's input gate has to drive the start menu.

## The closing view (assumption 1)

Camera 40 from the canal's end on the line, 30 up: s = -25 to -28, d = 21 to 25 away from the dock's
side. A point on the axis k short of the canal's end is `40 - k cos θ` ahead and `k sin θ` to the
side. So the ring (k = 0) and the column share one vertical plane and stack exactly; the boat
(bow k = 4, stern k = 13) lies to the side.

- **Tilt about 25 degrees** (window about 23.5 to 27.5): column top at 0.88 of the half-height, stern
  at -0.88. No sky: the horizon is above the picture.
- **Stern, across, view straight along the line:** 0.78 to 0.88 of the half-width at 402x664, but
  **1.02 to 1.16 at 390x844**: up to about a unit of stern is cut off. Turning 3 degrees towards the
  boat brings the worst case (θ = 39) to 0.97; θ = 32 needs 1 degree. Neither `endBack` 44 nor
  `endHeight` 32 fits it without the turn.
- **Turn against AC-6's tenth of the width:** a turn ψ shifts the column from the ring on screen by
  about `0.22 tan ψ / tan(half-width)`, in half-widths. At 390x844, 3 degrees gives 3% of the width;
  the limit is about 9 degrees. Comfortable. One turn can serve all screens (no aspect test).
- **Measured:** at 30/40, with the view allowed to turn up to 14 degrees off the line (steps of 2)
  and tilt 18 to 40, boat, ring and whole column fit with a 3% margin on all twelve seeds at 16:10,
  402x664 and 390x844, at most **0.08** of the column hidden (AC-6 allows 0.2). 30/44, 30/48 and 32/40
  (0.03 hidden) also fit; 30/36 does not. The turn actually needed was not recorded.
- **Outside the map:** the eye is about 20 beyond the edge (x = -84 to -85). At tilt 25 the foot of
  the picture still lands just inside it (x = -63 to -53), so the near edge is at most marginal; it
  shows at a tilt under about 24. The sheet shows beyond the far edge and at the far sides.
- Trees cannot hide the boat: the sight line passes over the nearest (16 from the lock) at 10 or more.

## The two rises (assumption 2)

| Rise (rough path, new end)                             | Length   | Time   | Average | Peak     |
| ------------------------------------------------------ | -------- | ------ | ------- | -------- |
| 1: first view to s = -14.8, 7 up                       | 11.6     | 1.5 s  | 7.7     | 11.6     |
| 2: to 30 up, 40 out on the line, turning 34-41 degrees | 34 to 36 | 1.75 s | 20      | about 30 |

Peaks are 1.5 times the average (`ease`, smoothstep). Yaw peaks at 29 to 35 degrees a second; tilt
hardly changes (30 to 25). Some 2.6 times the first rise, as the spec's Known limits say.

- **Clear (AC-7):** from the middle pose the camera only climbs and moves away from lock and boat
  (never nearer than about 9). It is over 15 up before it reaches where trees can stand.
- **AC-5:** at the middle pose (tilt 30) the top of the picture is 7.5 degrees below level, so the
  light is out of view at any width; it enters during the sweep, after the cut's end.
- **AC-18:** rough's beats give touch 4.0, camera 4.5 to 6.0 to 7.75, boat at rest 7.2, glint 8.25 to
  10.25, ring lit **11.25** on every screen once `turn` is gone. Within 10.5 to 11.5.
- **AC-19:** ease each rise to rest; no glide, so still from 7.75 on.

## Skipping (assumption 3)

From any pose on the path, easing position, turn and tilt together to the closing pose in 1 s clears
everything: from the first pose (d = +3) the camera crosses the canal about 5 up, over the boat
(top 1.3) wherever the boat is, moves backwards from the lock's posts, and is 15 up before woodland.
Peaks about 65 units and 90 degrees a second from the first pose. **`Opening.time` must not simply
jump to the end**: `update` fires the thud when time crosses the touch (rough), and AC-16 wants none.
Skip needs its own state, with the sound cues (water fading, wind) following it.

## Coming down (assumption 4)

**Aim.** The line is aimed only on an event: mouse `pointermove` (`src/main.ts:403-435`) and the
release that starts a survey (`:452-465`); touch `TouchInput.move` while sliding
(`src/ui/touchInput.ts:130-163`) and a tap. With the cursor or finger still, the line keeps its world
point while the land moves up to some 20 units under it: AC-22 fails. Each frame of the move:

- mouse: if surveying, not `game.sealPoint`, no drag or press under way and the pointer is over the
  canvas (`cursor !== null`), raycast the last client position and `updateSurvey` (keep the position;
  `lastX/lastY` are it);
- touch: a new `TouchInput` method for a finger that has aimed (`sliding && aimedNow && held`, no
  camera gesture): aim at `ground(last - survey.touchLift)`. A lifted finger has placed the line,
  which rightly stays on its land.

**Presses on moving things.** The ring and the seal are tested where they are on screen _now_
(`src/ui/press.ts:49-77`, `src/main.ts:285-297`, `touchInput.ts:215-217`). Mid-move they travel
hundreds of pixels a second, so a press on the ring (to cancel) or the seal (to approve) slides off
under a still pointer and does nothing. The second click "in the same spot" compares world points
(`Surveyor.sameSpot`, `src/core/surveyor.ts:59-63`), so it re-places instead of pressing. Esc, Z and
a right click still cancel. **Settled by the spec (AC-22):** during the move a press on the ring or
seal goes by the cursor's or finger's own travel from where it went down (as `sameSpotPress`,
`main.ts:292-299`, already does), and a still one always counts.

**Approving within the 2.5 s. Settled by the spec:** the camera settles into the gameplay view first,
then follows the crew. `LineJob.focus` would otherwise make `rig.track` start following
(`cameraRig.ts:98-122`) while the move writes target and distance, so run the move in place of
`track`/`update`, as the rough `if (!playOpening(dt))` does; following then starts at its first
`track`.

**What cancels it.** Latch a "cancelled" flag from: a drag that really moves the camera (orbit or pan
with `dragged >= 6`), wheel, the held arrows and Q/E, a one-finger drag when the end is not held, two
fingers, and the weir opening (`game.events.onLock`, `main.ts:114`). Note `pointerdown` with the
right button sets `mode = 'orbit'` and any jitter calls `rig.orbit` (`main.ts:375,417-418`), so a
right click that only cancels the survey must not count. A stray trackpad scroll at the closing view
leaves the player 30 up for good. If the weir is opened first, following keeps the closing view's
turn and tilt (it changes only target and distance), so the boat is followed from there.

**What starts it.** The first `onSurveyStart` (`main.ts:124`) after an opening that played; not
after a map is regenerated (drop it in `build()`).

**Cost.** Re-aiming every frame is what a moving mouse already does (planner, path sketch, clearing
preview, paper cut-outs), but here together with a moving camera (grass, shadows) and on a phone with
a still finger. Check on a phone; `game.updateSurvey` can be skipped when the ground point has barely
moved.

## The two end poses (assumption 5)

- **Gameplay view** (`src/main.ts:158-163`): target `lock.pos + dir * 12` at H, azimuth
  `atan2(-dir.x, -dir.z)`, polar 1.0, distance 46: eye 24.9 up, at s = -27, pitched 33 down.
  `setDistance` runs `apply`, which eases `target.y` 20% a call towards the surface
  (`cameraRig.ts:139`), so the settled target is on `surfaceAt`. Exactly reproducible and inside every
  limit (`camera.minZoom` 8, `maxZoom` 150, polar 0.15 to 1.42). Make it one function used by `build()`
  and the come-down, ending with exact values (AC-10).
- **Closing view at handover:** polar about 65 degrees, distance 60 to 70 to the land ahead: within
  limits. Only the target is clamped to the map (`cameraRig.ts:131-135`), so the eye may stay outside.
  `takeOver` (rough) raycasts along the look for the target; no jump. The first drag pivots on the
  hill.
- **The move:** eye travels 24 to 26, turns 32 to 39 degrees and tilts 25 to 33: peak about 15 units
  and 23 degrees a second, never under 24 up. Nothing to hit. Interpolating the rig's own numbers
  (target, azimuth the short way, polar, distance) suits it.

## Glint, ink, dry cut (assumption 6)

- The column (at least 92% visible) stands on the picture's middle line, right over the ring. **Camera,
  light and canal end are in line in plan, so an arc in that vertical plane draws as a straight vertical
  drop.** The glint reads as an arc only by swinging sideways, and the spec's own shape gives that: it
  comes down along the canal's axis produced, which runs θ off the line, to the side away from the
  boat. It must join the axis within about 16 of the end to stay in the picture at 390x844.
- An apex up to about H + 20 is in the picture and clears hill and trees. Work out the path once per
  map.
- **Ink:** 8 units from s = 6 to 14 reach 0.45 of the half-width at 390x844, seen at about 32 degrees
  down: it shows well. The ring covers its first 2. `SurveyGuide` already draws a straight 8-unit
  line from the end on ring hover (`HOVER_LINE`, `src/view/surveyGuide.ts:50,340-344`), but with
  wash, banks, ticks and end bar (`:593-675`): give the single stroke its own view, reusing
  `InkStrips` (`:84`, private: export it) and `INK`. Nothing is in its way: woodland keeps 16 from
  the lock, flowers 14, the village path 7 from the lock.
- `map.stub` is pushed into the canal at build (`src/core/site.ts:58`), s = 3 to 6, with a sloped end
  to about 8.75.
- At 136 away the haze takes about 15% of the land's colour (`main.ts:54`, `fogDensity` 0.003); the
  light ignores fog (`goal.ts:93`).

## Boat, sound, loading screen (this branch's code; built (rough) except as noted)

- The boat's place is `lockRun.boat.s`, read through `lockRun.boatPose()` (`src/view/boatView.ts:29-46`).
  `lockRun.poseAt(bow)` is pure (`src/core/lockRun.ts:253-258`). The wake needs its own `WakeTrail`:
  `LockRun.update` resets the trail while `s <= 2` (`lockRun.ts:165`).
- The top rail is only 0.05 ahead of the waiting bow, hence `opening.recoil` 0.8.
- `creak` and `clack` are private (`src/ui/audio.ts`); `setCanal(false, true, false)` drives the lap
  loop with no canal; `start()` brings the wind in at once, so the opening holds it back. For Space
  and Enter, call `start()` on `keydown` (`keyup` is no user activation). A thud is a new method;
  `blocked()` is a sound the player reads as "you can't". The iPhone ringer switch silences it.
- `#loading` is `index.html:25-43,179`; `main.run` fades it after the first frame (`main.ts:762-782`).
  `LoadingScreen`'s `InputGate` (`src/ui/loadingScreen.ts:33-91`) listens in capture and stops
  propagation, so **listeners on a button in the page never fire**: drive the start menu from the
  filter, or let its events through. Seal: `src/view/sealShape.ts` is pure, so a 2D canvas can shade
  the stamp, as `src/ui/undoButton.ts:90-105` draws parchment; colour `#92101c` (`waxSeal.ts:98`).
  `Press` (`press.ts:49-82`) has the release and slide-off rules; `Pressable.name` is typed
  `'ring' | 'seal'`.
- Ring: `ringLook()` (`main.ts:324-339`) gives `shown: endUsable(game)`, true from the start; add the
  opening's say and this once's fade time (`src/view/canalEnd.ts:132-150`). Undo scrap is hidden with
  nothing to undo. Gate `pointermove`, wheel, keys, held arrows and the panel during the opening.
- `ConfigStore` merges saved keys over defaults (`config.ts:444-455`). Bench uses defaults
  (`main.ts:36`), so `run()` keeps its bench branch ahead of the menu (`:764`). `loading.spec.ts`
  expects `#loading` to read "Loading...".

## Conflicts

Nothing in the final spec contradicts itself or a limit of the code. **Settled by it:** the line is
about 35 degrees off the canal's own (32 to 39 by seed); on a narrow screen the closing view turns up
to about 3 degrees towards the boat; the glint's arc swings out to the side; a line approved during
the come-down is followed once the camera has settled; a press on the ring or seal then goes by the
cursor or finger; and `code:`/`tests:` list `press.ts`, `touchInput.ts` and their tests. Still to
bear in mind:

1. **Specs it changes:** look-and-feel AC-21 (input from the start of the fade, line 270), "no start
   button" (line 385) and "fades ... to show the opening view" (line 138); camera-and-controls has no
   automatic move but following. Existing drift: survey AC-21 and AC-22 name `tests/endPress.test.ts`,
   which does not exist.

## Already there

- Loading parchment, fade and `look.loadingFade`; input made while loading is dropped
  (`loadingScreen.ts:33-58`).
- The boat waiting where AC-3 says, with bob, roll and waterline; the supply canal, dry cut, shut
  gates, dock light, ring glow and fade; creak and knock recipes; the seal's press rules and shape.
- The gameplay view as a pose (`main.ts:158-163`). An 8-unit ink line from the canal end (hover).
- Survey start and cancel events (`onSurveyStart`, `onSurveyCancel`), weir event `onLock`.
- (rough) the clock, camera path, boat staging, sound, start press, `standAt`/`takeOver`.

## Seams

- **No `Game` growth, no `Activity`** (it would live in `Game`, steer `focus` and risk AC-13). No undo
  changes, build queue or `CLEARABLE_KINDS`.
- Units: `src/core/opening.ts` (timeline), `src/view/openingCamera.ts` (path from map and settings),
  `glint.ts`, `inkTrail.ts`, `src/ui/startMenu.ts`. The come-down fits `openingCamera.ts` or its own
  small unit (pure interpolation between two rig poses, plus the cancel latch), so it is testable
  without `main.ts`. `main.ts` is the temptation to grow: the re-aim and the cancel sources belong
  behind that unit's narrow interface.
- `cameraRig.ts` needs a way to pose itself outside its limits (`standAt`, rough) and, for the
  come-down, its public `target`, `azimuth`, `polar`, `distance` suffice.
- Config: `opening` group, a panel row per key (`tests/panel.test.ts:21`). The rough code has
  constants that AGENTS.md would have in config (`MID_TILT`, `THUD_PAUSE`, `DRIFT_BACK`, `ROCK_TIME`
  and so on); any turn off the line is one more.
- Started only from `run()`, never `build()`: AC-11.

## Look-dev

- Start menu, rest and pressed, laptop and phone: a DOM subject like `undo-button`
  (`src/studio/subjects.ts:244`). Glint and ink trail: a new subject (`canal-end` at `:391`).
- Judge the glint's sideways swing on the sheet or in the game: see assumption 6.
- The light is pale against the sky low down; the new view sees it against land and sheet.

## Performance risks

- Menu, one glint, one ink mesh: negligible.
- **The closing view sees nearly the whole map** from 30 up: more grass tiles and trees than the
  gameplay view, `grass.thin` running as the eye moves (`src/view/grass.ts:189`), now during a sweep
  of 20 units a second. Worth a bench view of that pose, and it is where the game idles.
- Come-down: moving camera plus a survey replanned every frame (see Coming down).
- First shot: grass, lock and boat fill it; the moving boat redraws shadows
  (`src/view/shadowPace.ts`). Behind the menu the game renders every frame under an opaque page.
- SwiftShader: keep `play` off except in the opening's e2e and one QA scenario; frame time is capped at
  0.5 s (`src/core/clock.ts:7`), so AC-22's e2e step should not rely on wall time.

## Build notes

- **Saved settings override new defaults.** `ConfigStore.persist` stores the whole config, so a
  browser that changed any setting on the rough build keeps `endBack` 29, `endHeight` 13, `endTilt` 19,
  and `endBack` now means something else. Rename the keys, or have the owner reset before the pause.
- Measure AC-6 with the final path: one turn off the line and one tilt for all seeds and shapes; the
  rough `tests/openingCamera.test.ts` has the helpers (hull corners, `columnHidden`, trees).
- The canal's end is s = 6 (last point of `map.stub`), not the rough `RING_PAST` 6.05.
- **A press that skips must not reach the game:** swallow the whole gesture (`pointerup`, `click`,
  `contextmenu`, `keyup`, key repeats). The menu's own release must not count as a skip.
- `opening.play` off must leave today's page load exactly.
- `.claude/hooks/adopt.py` commits everything changed under `specs/`, the SVG included.
- `warmUp` uses `build()`'s camera (`main.ts:165`); warm the first shot too.
- A resize or rotation changes where the boat comes into view; the camera path no longer depends on
  the screen.
- `#fps` may stay (AC-12).

## Code map

- `src/main.ts` `5e6e1de9ef15` wiring: build, gameplay view, input, aim, frame loop, run
- `src/boot.ts` `17271b6edde8` starts the game after the loading screen is drawn
- `index.html` `97a1bcd73934` the loading screen, fps, banner, styles
- `src/ui/loadingScreen.ts` `86c8a1e34d55` input gate and fade
- `src/ui/touchInput.ts` `ccf762551559` touch aiming, presses, camera gestures
- `src/ui/audio.ts` `8466631510b9` synthesized sound, start, creaks, knocks
- `src/ui/press.ts` `fce4034b2d5d` press and release rules
- `src/ui/undoButton.ts` `88b0d346f546` the undo scrap, DOM canvas precedent
- `src/ui/panel.ts` `d59438003ff0` tuning panel schema
- `src/core/config.ts` `1885cdf08429` settings and storage
- `src/core/mapgen.ts` `7e765e52e526` lock, dock, canals, trees, flowers
- `src/core/groundShape.ts` `c0ba7c0690e6` the hill and flat pads
- `src/core/heightmap.ts` `3921c6056b0c` surface and raycast
- `src/core/boat.ts` `e953b3dd5eb1` where the boat waits
- `src/core/lockRun.ts` `e26524f8a32c` pose, stern path, trail
- `src/core/boatPose.ts` `9241e4558189` hull pose on a track
- `src/core/wake.ts` `b234f8055c41` stern path
- `src/core/wakeTrail.ts` `34482f915465` wake strength over time
- `src/core/waterArea.ts` `5a7d137e9e90` water the wake is clipped to
- `src/core/lockGates.ts` `af2c41088183` gate measurements
- `src/core/game.ts` `52055f9fc845` focus, survey, weir, update
- `src/core/surveyor.ts` `ce8074406538` aim, place, same spot
- `src/core/lineJob.ts` `e3c2fc327ddc` what the camera follows while a line is worked
- `src/core/site.ts` `ac094b847a12` pushes the stub into the canal
- `src/core/activity.ts` `c359855f601e` the Activity seam
- `src/core/villagePath.ts` `f8fec6d1d476` keeps the path off the supply canal
- `src/core/nature.ts` `e36447e7c1fb` tree parameters
- `src/core/clock.ts` `6810dfda7ea1` frame time caps
- `src/view/cameraRig.ts` `c858241c4c7a` camera limits and following
- `src/view/touchCamera.ts` `bd45294fa714` camera moved by fingers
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
- `src/view/grass.ts` `4a338c499cff` grass drawn and thinned by sight
- `src/view/shadowPace.ts` `065dc5b1a81f` when shadows are redrawn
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
- `tests/touchInput.test.ts` `b2f609b0f18a` touch input tests
- `tests/cameraRig.test.ts` `3abbf8659976` camera limits and following tests
- `.claude/hooks/adopt.py` `34cbf33adbcb` what adoption commits
