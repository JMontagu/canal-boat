# Audit findings: boat-and-completion

- Spec: specs/systems/boat-and-completion.md
- Date: 2026-12-31
- Commit: a6505c2d7f545a86aebf6a9d9c88e836d0d92eb3

Scope: the new Steering section, AC-16 to AC-21, the steering settings and the 2026-12-31
decisions. The rest of the spec is built. The spec edit was uncommitted at the time of the audit.
All distances below were worked out by hand from the code, nothing was run. Treat margins under
about 0.2 as unproven.

Terms: `L` = `boat.length` (9), `s` = the bow's distance along the track (`boat.s`), `P` = the
pivot, `R` = the radius of the canal's centre line, "outward" = toward the outside of a bend.

## Verdicts

1. **The boat turns about its centre today: holds on a steady bend.** `poseOn`
   (`src/core/boatPose.ts:13`) takes the track points `L/3` behind and ahead of the middle
   (`s - L/2`), heads along that chord and puts the hull's middle at the chord's midpoint. On an arc
   the heading equals the tangent at the middle, so the middle is the no-slip point, and the hull
   sits inside the line by `R(1 - cos(3/R))`: 0.87 at R 5. In bend entries and exits this is only
   approximate. There is no time smoothing. The pose is a pure function of the track, `s` and `L`.
2. **Room for the swing: holds on open canal, wrong in the tight places.**
   - Banks: room is `edgeOf` = 2.75 each side (`src/core/earthworks.ts:65`), tightest dig
     `canal.minRadius` 5 (`src/core/config.ts:228`). With the pose in Build notes the farthest point
     on a steady R 5 bend is 2.31 outward (today 1.18) and 1.67 inward (today 1.67). Entering a
     bend from a straight the stern reaches about 1.9 outward. A full R 5 S-bend stays within about
     2.3. So **the swing never needs to soften for the banks**, down to R of about 2.8 (the panel
     allows 2.5, `src/ui/panel.ts:72`). "Keeps a little to the inside" is already what the chord
     does; an extra inward offset is not needed and would only hurt under bridges.
   - Bridges: the hole is `bridge.channel` 3, so 1.5 each side. On a steady bend every part of the
     hull passes through it. Full swing needs R of about 8.5 (today's centre pose: 6.4, set by the
     inner side, which the pivot does not change: `0.8 + 4.5/R`). Softening to the middle only helps
     between R 6.4 and 8.5; below 6.4 the boat touches whatever the pivot (the existing Known limit).
   - Gates and quay: see 3.
   - **Softening must be tied to the actual tight places (a bridge, the gates), never to curvature
     alone**, as the spec now says. A curvature threshold high enough to protect bridges (R under
     8.5) would soften most bends players dig at the snap radius of 5.
3. **AC-19 (departure, AC-1, AC-2): AC-1 and AC-2 hold; departure is wrong for an early bend.**
   - The canal is only guaranteed straight to 6 from the lock's middle (the stub,
     `src/core/mapgen.ts:12`, `:443`). Gates open to leave about 1.28 to 1.4 either side between
     2.2 and 3.9 along (`src/view/structures.ts:50`, `:83`), lock walls 1.7 (`:44`), supply lining
     1.39 behind -2.2 (`src/view/masonry.ts:26`).
   - With pivot 0.33, an R 5 bend starting at 6 swings the stern corner to about 1.55 (tip 1.8, about
     1.5 with the rudder over) at 3.3 along: **it hits the open gate**. Today's pose is at about 0.4
     there. A bend starting beyond about 7.5 to 8 clears. So this happens when the first surveyed
     line turns hard at once. The AC-9 test (`tests/cargoBoat.test.ts:99`) only digs seed 7's
     gentle route and would not see it.
   - A straight departure and the waiting pose are unchanged (the chord stays on the straight).
   - AC-1 and AC-2 are arithmetic on `s` (`src/core/boat.ts:65`, `src/core/water.ts:125`). On a
     bend the drawn bow leads `s` by about 0.15 (today it lags by 0.36), inside `bowClearance` 0.2.
     The stern is drawn ahead of `s - L`, so stays in deep water. At R 3 the lead is about 0.25.
   - AC-10 on seeds 1 to 12: expected to hold (see 5 on how gentle those canals are), not run.
   - AC-11: holds (2.31 against 2.75).
   - AC-9 with a tight bend straight after the lock: softening to 0.5 near the gates is enough, as
     that is today's pose, which by hand clears gates, walls and lining for an R 5 bend from 6.
   - AC-15: **holds at full swing, at the angles already promised: 20 degrees from the quay's side,
     50 from the other.** No narrowing and no retuning of `boatTrack` is needed. See "AC-15 at full
     swing" below.
4. **Rudder and tiller can move separately: holds, with work.** They are merged into the shared
   `timber` mesh (blade, tiller) and `iron` mesh (two straps) by `steering()`
   (`src/view/cargoBoat.ts:267`). At 35 degrees nothing collides: the tiller's end moves to about
   0.5 off centre (beam half 0.8) and slightly aft, clear of the cabin door and roof
   (`cabin()`, `:212`); the blade moves about 0.35 off centre, toward the inside of the turn; lock
   walls (1.7) and banks have room. A hinge at model `z = STERN` (-2.6, `:27`; 3.9 aft of middle at
   default size) works, overlapping the stern post by about 0.02.
5. **Curvature known ahead and smooth: known ahead holds; smooth is wrong from the raw line.** The
   whole track exists from `open()` (`src/core/lockRun.ts:128`), so lookahead is `pointAt(s + x)`
   (`:221`). But the track is a 0.5-spaced polyline, and survey steering turns at the full rate then
   runs straight (`src/core/steering.ts:8`, `src/core/routePlanner.ts:94`). The seed route is very
   gentle (a Bezier with R of 70 or more, `src/core/mapgen.ts:358`), dug by the test helper in legs
   of about 6 (`tests/helpers.ts:103`), so by reading it is a line of single 5 degree kinks: a
   rudder driven by local curvature would twitch at each. It needs an arc-length window of 6 or
   more, preferably weighted so a kink ramps in and out (a flat window still steps over 0.5 of
   travel, about 0.14 s). Sample by distance, not per vertex: `boatTrack`'s eased part has uneven,
   sometimes tiny segments. At a sharp corner the S-shaped ease makes the rudder go outward, then
   inward, then middle; that is real steering, but should not be read as flutter. Player S-bends
   can reverse between +1/5 and -1/5 with no straight between. Past the track's end `pointAt`
   clamps, so a window there must be guarded.
6. **`boat.rudderSwing` and the defaults: holds** with the spec's swing 1.5 and soft limit (formula
   and values in Build notes). Larger than life on gentle bends, never clipped. From the default
   camera (70 units, 45 degrees, `src/view/cameraRig.ts:16`, `:28`, about 15 px per unit on a 900 px
   screen) 35 degrees moves the tiller's end only about 7 px: the spec now calls it a close-up
   detail (`camera.minZoom` 8, `src/core/config.ts:310`, shows it well).
7. **Live changes at once: holds.** Nothing about the boat's settings is baked into the track:
   `boatTrack` takes only the canal and dock, and `boatPose` reads `cfg.boat` each call
   (`src/core/lockRun.ts:246`). Only `boatReach` (`bowClearance`, `minDepth`) is fixed at opening.
   Keep the rudder's target and the softening pure functions of (track, `s`, cfg), worked out when
   read. Only the ease to the middle on stopping needs state.

## AC-15 at full swing

Worked by hand on `boatTrack` (`src/core/boatTrack.ts:37`) with the pose in Build notes, straight
approach reaching the dock, limits as the test has them (`tests/boatTrack.test.ts:82`; fenders and
cap from `src/view/masonry.ts:149`). Not run: the auditor cannot run scripts. Good confidence, as it
agrees with today's passing 20 and 50; confirm with the test.

| Side   | Safe | Clearance | Binding point                                         | Fails from  |
| ------ | ---- | --------- | ----------------------------------------------------- | ----------- |
| Quay's | 20   | 0.06      | mid-hull over the quay cap (2.15), 3.65 before dock   | about 21    |
| Other  | 50   | 0.10      | mid-hull, far side, at the dock: outflow lining, 1.39 | about 55-56 |

- At 55 from the other side the margin is about 0.00, at 25 from the quay's side about -0.2.
- The swinging stern and rudder never bind: while still angled they are upstream of the quay or
  inside it. On the far-side approach the track never reaches the quay's side of the outflow.
- The binding points are mid-hull, placed as today (same chord), so the pivot does not move the
  limits. An earlier estimate that the stern nears the fenders at 50 was wrong (a sign error).

## Conflicts

- Softening cannot rescue a bridge on an R 5 bend (verdict 2; already a Known limit). `LockRun`
  knows nothing of bridges or gates (`src/core/lockRun.ts:80` takes `hm`, `H`, `lock`, `outflow`,
  `dock`), so place-aware softening means passing `site.footpath.bridges` in (they come and go with
  undo, only while the lock is closed) and putting the gates' reach in core.
- Existing drift: `BoatView` indexes `prof.bed` (canal samples) with `pose.sample`, a `boatTrack`
  index (`src/view/boatView.ts:43`). Harmless while the water level covers it.
- Existing drift: the studio subject still says "6 long and 1 wide" (`src/studio/subjects.ts:175`).
- Spec front matter omits from `code:` `src/core/boatPose.ts`, `src/core/boatTrack.ts`,
  `src/view/boatView.ts`, `src/view/cargoBoat.ts`, `src/studio/boat.ts`, `src/ui/panel.ts`; from
  `tests:` `tests/cargoBoat.test.ts`, `tests/boatTrack.test.ts`, `tests/lockRun.test.ts`,
  `tests/liveColours.test.ts`. The build's new rudder module and its tests belong there too.

## Already there

- Rudder on a stern post with a long curved tiller, fixed (`src/view/cargoBoat.ts:267`).
- A smooth heading from a two-point chord, and keeping inside on bends (`src/core/boatPose.ts:13`).
- The whole track ahead, rounded at the outflow with no heading jump (`src/core/boatTrack.ts`).
- Everything about size and pose read live (`CargoBoat.configure`, `src/view/cargoBoat.ts:446`).
- `boat.moving` tells under way from stopped (`src/core/boat.ts:49`).

## Seams

- No new `Activity`, undo change, build queue item or `CLEARABLE_KINDS` entry. `Game` need not
  grow: `LockRun` is already the activity that owns the boat.
- Core: the pivot goes into `boatPose` (`src/core/boatPose.ts` or `LockRun.boatPose`). The rudder
  angle and softening are a new small module (for example `src/core/helm.ts`), with `LockRun`
  exposing the angle and advancing the stop ease in `step` (`src/core/lockRun.ts:165`).
- Config: four fields in the `boat` interface and defaults (`src/core/config.ts:32`, `:239`), four
  sliders beside `src/ui/panel.ts:88`.
- View: `CargoBoat` gets a rudder group and a setter; `BoatView.place` feeds it.

## Look-dev

- The swung rudder goes through the studio first (spec, AC-20). `boatScene`
  (`src/studio/boat.ts:22`) can place the boat in any heading but cannot pose the rudder until
  `CargoBoat` has the setter. It needs three boats (hard over each way and middle) with cameras
  from above and astern, then `docs/studio/boat.jpg` renewed.
- AC-20's in-game shots, near and far, need a sharp bend: the QA playthrough (`qa/playthrough.spec.ts`, seed 7)
  follows a very gentle route where the rudder barely moves.

## Performance risks

- One boat. Splitting the rudder adds 2 meshes (timber, iron): 2 draws, 2 shadow draws, and 2 hover
  shells while hovered. Nothing grows with the map in the view.
- Per frame: `pointAt` scans the track linearly (a few hundred points) and `boatPose` calls it 3
  times; a rudder window adds perhaps 3 to 10 calls. Small; a binary search over `trackDist` is easy.
- Nothing that affects SwiftShader noticeably.

## Build notes

- Superseded behaviour: the fixed rudder (2026-12-30).
- The hull's size, 9 by 1.6, must not change.
- Rudder angle: `rudderMax * tanh(rudderSwing * atan(d / R) / rudderMax)`, signed by the turn, both
  angles in the same unit. `d` is the distance from the pivot to the rudder's hinge along the hull:
  about 5.4 at default (hinge 3.9 aft of middle, pivot 1.5 forward). It follows `length` and `pivot`
  (and the softened pivot). Degrees at swing 1.5, max 35:

  | R            | 5   | 8    | 10   | 12   | 20   |
  | ------------ | --- | ---- | ---- | ---- | ---- |
  | True, d 5.4  | 47  | 34   | 28.5 | 24   | 15   |
  | Shown, d 5.4 | 34  | 31.5 | 29   | 27   | 20   |
  | Shown, d 6   | 34  |      |      | 28.5 | 21.5 |

  It exceeds true to life for bends gentler than about R 9, and stays under it on tighter ones. R 5
  and R 8 differ by only about 2 degrees.

- At the quay the swing is full unless a bridge stands close by, and the bridge takes precedence.
- Simplest pose that meets AC-18 and reuses `poseOn`: `c = poseOn(pointAt, s - pivot * L, L)`;
  heading `c.dir`; hull middle `c.pt - c.dir * (0.5 - pivot) * L`. That is today's pose taken at
  `P`, with the hull slid aft. On a steady arc the no-slip point is exactly `P`. At pivot 0.5 it is
  today's pose. It is continuous, so AC-18's "no jump" holds if the softened pivot is continuous.
- Keep returning the hull's middle from `boatPose`: `BoatView`, the water-surface sample and
  `LockRun.focus` (`src/core/lockRun.ts:93`) use it, and `tests/world.test.ts:379` expects
  `s - L/2` on a straight (which the formula gives).
- Tests that call `poseOn` directly with the middle must move to the new pose:
  `tests/cargoBoat.test.ts:159` (AC-11), `tests/boatTrack.test.ts:73`, `:90` (AC-15).
  `tests/pathBridgesRun.test.ts:118` (AC-10) goes through `run.boatPose()` and follows by itself.
  All must also sweep the rudder's swung positions (AC-19).
- AC-9 needs a new case: a hard turn dug straight from the stub's end. Softening at the gates can
  begin on the straight unseen, as the pivot moves nothing there (the middle stays `s - L/2`).
- Lead: the heading starts to change when the chord's front point, `P + L/3` (about the bow at
  pivot 0.33, behind it above, 0.75 ahead at 0.25), reaches the bend. Measure `rudderLead` from
  there, including any smoothing window. So the rudder is over while the hull is still straight
  just before a bend: AC-16's "on a straight" means away from bends.
- A boat can stop on a bend, so the ease to the middle needs `boat.moving` (`src/core/boat.ts:49`)
  and time; the track alone is not enough.
- `tests/world.test.ts:370` counts 5 hover shells; a split rudder makes 7.
- `tests/pathBridgesRun.test.ts:78`, `:102` take `group.children[0]` as the rocking inner group, so
  hang the rudder under `inner`.
- Share the materials in `this.mats` with the rudder meshes, so colours and fade apply
  (`tests/liveColours.test.ts`, `setAlpha`). `getObjectByName('timber')` returns the first match, so
  add the hull's meshes first or name the rudder's differently.
- `dispose` (`src/view/cargoBoat.ts:467`) frees only direct mesh children of `inner`; it must
  traverse.
- `inner` is scaled unevenly (`beam / 1`, `length / 6`: 1.6 and 1.5), so a child's rotation shows as
  `atan(tan a * sx / sz)` (35 shows as 36.8, more with other sizes). Set the child's angle to
  `atan(tan a * sz / sx)` so `rudderMax` is true on screen.
- The hinge gives the spec's directions by itself: blade aft and tiller forward move to opposite
  sides.
- Picking is recursive and the shimmer is attached at construction (`src/view/shimmer.ts:68`,
  `src/view/world.ts:137`), so a rudder built in the constructor is covered.

## Code map

- `src/core/boat.ts` `e953b3dd5eb1` the bow's progress, phases, fade
- `src/core/boatPose.ts` `34ab9b034d88` the chord pose
- `src/core/boatTrack.ts` `026d0b755397` the rounded track into the outflow
- `src/core/lockRun.ts` `f8754b304033` track, `pointAt`, `boatPose`
- `src/core/config.ts` `88a8f344f546` settings and defaults
- `src/core/water.ts` `2d85bc34dc0b` where the bow stops
- `src/core/mapgen.ts` `7e765e52e526` lock stub and seed route
- `src/core/routePlanner.ts` `6d6d14861d87` survey lines
- `src/core/steering.ts` `633f8a8c39dd` turn-limited steps
- `src/core/bridgeShape.ts` `313a915f3c2e` bridge hole and arch
- `src/core/earthworks.ts` `7c88147f040f` `edgeOf`
- `src/view/cargoBoat.ts` `960954244424` the model
- `src/view/boatView.ts` `4fb439d8070a` places the model
- `src/view/shimmer.ts` `2f22bbff1be8` hover shells
- `src/view/world.ts` `2645988f98e0` picking, shimmer, stone banks
- `src/view/structures.ts` `b25316e69a78` lock walls and gates
- `src/view/masonry.ts` `c9d11007a718` stone lining
- `src/view/cameraRig.ts` `c858241c4c7a` default camera
- `src/ui/panel.ts` `ce8fef3cbd11` sliders
- `src/studio/boat.ts` `7271dfe33d8a` the boat's studio scene
- `src/studio/subjects.ts` `b7471aa520ed` studio subject list
- `tests/cargoBoat.test.ts` `4fd37700a53a` AC-8, AC-9, AC-11
- `tests/boatTrack.test.ts` `9a56b4a19f0e` AC-15
- `tests/pathBridgesRun.test.ts` `3f1edadbdfd7` AC-10
- `tests/world.test.ts` `92edb4c4a317` AC-5, AC-12, AC-13
- `tests/game.test.ts` `681cba5c0942` AC-2, AC-4, AC-7
- `tests/helpers.ts` `72c9cbc45c19` how tests dig
- `qa/playthrough.spec.ts` `540c1688a1c9` the QA run on seed 7
