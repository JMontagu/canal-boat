# Audit findings: boat-and-completion

- Spec: specs/systems/boat-and-completion.md
- Date: 2026-12-31
- Commit: 1c1dfbbc92920b062fd8c8268160e446c853d2d7 (the spec change audited was uncommitted in the
  working tree: "Sitting in the water", "A touch of colour", two edits under "The boat", AC-22 to
  AC-30, their Tuning list, one Known limit, one Out of scope line, four Decisions)

This was a full audit of the new work. AC-1 to AC-21 were not re-checked, except where the new work
can break them.

## Verdicts

1. **The stern's past path can be worked out without history: holds.** The boat's pose is a pure
   function of the bow's distance `s`: `poseOn(pointAt, bow, length, pivot)`
   (`src/core/boatPose.ts:18`), with `LockRun.pointAt` (`src/core/lockRun.ts:238`). The swing is
   included. The softened pivot is also a pure function of `bow` (`Softening.pivotAt`,
   `src/core/softening.ts`, memoised per 0.1), though `LockRun.pivot` (`lockRun.ts:274`) only asks
   for the current `boat.s`, so it needs a `pivotAt(bow)` form. So the stern at any past
   `b` in `[max(LOCK_BOW, s - reach), s]` is `pose(b).pt - dir * length / 2`. A part-way weir close
   or a short stop freezes `s` (`src/core/boat.ts:48-60`), so the path stays right.
   **Speed is not available.** There is only `Boat.moving` (`boat.ts:35,45`); motion is
   `boat.speed` (or the front's pace) with an abrupt start and stop. Growing at set-off comes free
   (the range starts empty at `LOCK_BOW`); dying away after a stop needs one eased 0..1 scalar,
   like `LockRun`'s `helm` (`lockRun.ts:57,173`, `HELM_EASE` 0.8 s). That is state, not history.
2. **Something can be drawn on the water cleanly: holds.** The water is one `ShaderMaterial`,
   `transparent`, `depthWrite: false`, double sided, `fog: true`, cloud shade by `sunThrough`
   (`src/view/waterMesh.ts:80,91-96`), all pieces at `renderOrder` 2 (`:185-240,407`), surface at
   `level + 0.02` (`:123`). It writes no depth, so an overlay a hair above it cannot z-fight with
   it; `renderOrder` above 2 (below the shimmer's 10) draws after it. The boat's materials are
   `transparent` but write depth and draw first (order 0, `src/view/cargoBoat.ts:448`), so the hull
   hides what lies under it. Water inside the hold is hidden only because the hold floor (0.28) is
   above the water (`cargoBoat.ts:33`, `tests/cargoBoat.test.ts` "keeps the water ... out of the
   hold"); there is no mask. One quirk: during the boat's fade its depth still cuts a hole in
   anything drawn later beneath it (0.6 s, minor).
3. **The bob: holds, and a child would bob.** `CargoBoat.place` (`cargoBoat.ts:490`) moves the
   group by `sin(1.3t) * 0.03` and rolls/pitches the inner group (0.025, 0.015 rad,
   `BOAT_SWAY`, `:20`); at the stern the pitch is about 0.07 vertically. So the band and wake must
   not be children of the boat. Place them from `lockRun.boatPose()` and `lockRun.rudder`, at the
   water's height. Note the boat floats on `map.H` or `max(prof.level, bed + BOAT_SINK)`
   (`src/view/boatView.ts:37-43`), not on the drawn water (`level + 0.02`): use the latter.
4. **Kept off banks and stone: holds, mostly by depth testing.** Widths, half-widths against the
   boat's 0.8:
   | Place                                                                                           | Water half-width                                                                           | Water beside the hull |
   | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------- |
   | Open canal, depth 1                                                                             | 2.675 (`waterMesh.ts:280`; ground meets water at 2.75)                                     | 1.87                  |
   | Supply canal (stone)                                                                            | 1.37 (`waterMesh.ts:374`)                                                                  | 0.57                  |
   | Lock                                                                                            | 1.65 (`:317`); wall faces 1.70, capping overhangs to 1.56 (`src/view/structures.ts:45-46`) | 0.85                  |
   | Open gates, at the leaf tips                                                                    | about 1.1 between leaves (`src/core/narrows.ts` `gateNarrows`)                             | about 0.3             |
   | Path bridge                                                                                     | 1.5 (`bridge.channel` 3)                                                                   | 0.7                   |
   | Outflow and quay (stone)                                                                        | 1.37 (`:282`); fenders 2.2, quay edge 2.3 (`src/view/masonry.ts` `createQuay`)             | 0.57                  |
   | Behind the gates (exit quad, to 3.35)                                                           | 2.675 (`:342`)                                                                             | 1.87                  |
   | Banks, lining (top `level + 0.2`, out to about 2.25, `masonry.ts:22-45`), lock walls and gates  |
   | are opaque and stand above the water, so depth testing hides an overhang of a flat overlay. The |
   | waiting bow is only about 0.09 from the shut gates' face; a band wider than about 0.3 past the  |
   | bow would reappear on the lock water beyond the gate. A 9-long V that opens at 10 degrees or so |
   | reaches about 1.6 each side or more, so it is always clipped on the supply canal, the outflow   |
   | and the quay, not just "where the canal is tight".                                              |
5. **The fade can be shared: holds.** `Boat.alpha` sets the materials' opacity and hides the group
   at 0.01 (`cargoBoat.ts:484`). End of outflow: `alpha` follows `(gone - s) / 2.5`
   (`boat.ts:65-72`). Weir close: 0.6 s to 0, then `s` jumps to `LOCK_BOW`, then fades back in
   (`boat.ts:49-60`). The jump happens at alpha 0, and a wake clipped to `[LOCK_BOW, s]` is empty
   once `s` is back, so no old wake can show. Multiply the wake by both `alpha` and its own eased
   strength. The band follows the boat back into the lock as the boat fades in, which is right.
6. **Paint without new geometry: holds, with splits of existing triangles.** Each material is one
   flat-shaded mesh per bucket `hull | timber | cloth | iron | rope` (`cargoBoat.ts:37`), its
   vertex colour a grey shade only; hue comes from `look.boatHull/boatTimber/boatCloth` in
   `configure`. A new hue means a new bucket (material, mesh, shadow draw, shimmer shell).
   - **Roof:** a single zero-thickness sheet in 8 strips, x from -0.43 to 0.43 (`cabin`,
     `cargoBoat.ts:240-260`). Its "edge" can only be a rim strip on the top of the sheet (split the
     outer quads) and/or the top of the two gable faces. It shows from above; a line on the sheet
     does not show from level side on.
   - **Tiller:** a `TubeGeometry(curve, 16, 0.033, 6)` (`:298-304`), handle end at
     `(0, 1.07, -2.04)`. Move the triangles of a few tubular segments near that end to the ochre
     bucket, in the rudder group (mesh `rudder-<bucket>`), so it swings.
   - **Wet rudder:** not a separate piece from the tiller. Blade and tiller share the mesh
     `rudder-timber`, whose material is the hull's oak. The blade polygon (`:271`) has no vertex
     near the waterline (y about 0.15 in the model), so split it at about 0.22 to 0.24 and darken
     the lower part by vertex shade. That covers bob and pitch (at most about 0.09). A shader patch
     by world height would be exact but needs its own material.
7. **Shimmer and picking: holds, and both would catch a child.** `pick` and `hitsLockOrBoat`
   raycast `boat.group` recursively (`src/view/world.ts:251-280`), any mesh, visible or not.
   `HoverShimmer` shells every Mesh under it that is not instanced, not a `ShaderMaterial` and not
   `userData.noShimmer` (`src/view/shimmer.ts:63-66`). So keep the band and wake in their own group.
8. **Settings and fingerprint: holds, but the fingerprint proves little here.** `boat` is declared
   in `Config` (`src/core/config.ts`, type near line 32, defaults near 247), `look` colours near
   299; the panel is `PANEL_SCHEMA` (`src/ui/panel.ts:88-129`, `r()` and `c()` rows); Copy config is
   `ConfigStore.toJSON`, so new keys are included, and `mergeConfig` gives old saves the defaults.
   The fingerprint (`tests/fingerprint.test.ts`) dumps game state, not config, so new settings leave
   it identical. It also **never opens the weir**: no water, boat or lock run is in the dump.
9. **Size on screen.** Fov 45 (`src/view/cameraRig.ts:28`): at distance 70, pixels per unit =
   CSS viewport height / 58. At 800 px tall: boat about 124 x 22 px, a V 9 long about 124 px, its
   ends (spread 3 to 4) 40 to 55 px apart. Phone landscape (390 tall): 60 x 11 and 60 px. Phone
   portrait (844): about the laptop's size. Retina doubles device pixels
   (`src/main.ts:40`, ratio capped at 2). Foreshortening (polar 1.0) takes up to about half off
   along the view. **But the camera follows the boat at 34, not 70** (`cameraRig.ts:21,105-125`,
   `main.ts:518` `rig.track(game.focus)`; zoom changes the follow distance), so under way, unless
   the player pans, everything is about twice those sizes: 255 x 45 px at 800 tall.

## Conflicts

- **"From the default camera" is not what is seen under way** (verdict 9): the run is watched at
  the follow distance, 34. Tune the wake's faintness at both 34 and 70.
- **AC-25 "No part ... shows on ... the lock or its gates"** reads against AC-22 (the band shows in
  the lock) and against the spec's set-off (the wake lies on lock water as the stern leaves). It
  means the lock's stonework, timber and gates, not the lock's water.
- **AC-25 as a unit test** cannot test "shows" where depth testing does the hiding. Either the
  geometry is clamped to the water's half-width (then testable: every visible vertex is inside the
  water area), or the check is manual screenshots.
- **AC-29 "fingerprint before and after"** does not exercise the boat (verdict 8). The claim needs
  the boat and lock run tests unchanged, or the dump extended with a lock run first.
- **AC-29 "hovering or clicking the wake or the band does nothing":** over lock water, a ray
  through the band already hits the lock's floor and works the weir (`world.ts:251`). Read it as
  "they add no click or hover target of their own".
- **"Dulled... along the edge of the cabin roof":** the roof has no thickness (verdict 6), so there
  is no edge face to paint, only a rim.
- **No AC covers the wet oak of the rudder** (under "The waterline"). AC-22 is the water only. It
  also shows very little: a strip from the waterline to just above it, on a blade about 0.07 wide
  in the model, mostly seen from astern.
- **AC-27 "no other part of the boat is painted":** the wet darkening is a shade, not paint; the
  test should check the trim buckets and leave shade out.
- No conflict found with look-and-feel, water-and-lock, camera-and-controls or tuning-panel beyond
  these. The new settings must be in the panel (tuning-panel).
- **Code the spec doesn't mention:** `tests/world.test.ts:227-260` (AC-5) lists the boat's exact
  mesh names, so two or three trim meshes change it. `tests/liveColours.test.ts:77` types every
  `look` colour, so `boatTrimRed`/`boatTrimOchre` must be added to `USES` or it won't compile.

## Already there

- Eased strength that shows only while moving: `LockRun.helm` is the pattern (`lockRun.ts:173`).
- The fade to share: `Boat.alpha`.
- The hull's plan outline, for the band's shape: `hullOutline` (`src/core/hull.ts`), already used
  by softening and tests. It draws the rudder as straight, so the band's rudder part must turn
  about `HINGE` (5.6/6 from the bow) by `lockRun.rudder`. Its points are the hull's widest, not the
  waterline's (about 0.74 to 0.76 half-width at beam 1.6, strake 0.8); run the band's fill under
  the hull, where depth hides it, so no gap shows at the ends.
- The stern-swing path: `poseOn` plus `Softening`.
- Cloud shade and fog on a custom shader: the water's (`BRUSH_GLSL`, `CLOUD_GLSL`,
  `cloudShade.uniforms`, `UniformsLib.fog`, fog chunks). For a lit material, `sunlit`
  (`src/view/sunlit.ts`).
- Live boat colours and size: `CargoBoat.configure`.
- "No wake in the lock before set-off" falls out of the range `[LOCK_BOW, s]`.

## Seams

- **View:** a new view (say `BoatWake`, band and wake, or one each) reading `game.lockRun`, added
  to `World`'s view list after `this.boat` (`world.ts:150-180`), its group added beside
  `boat.group` but outside it and outside the shimmers; dispose it in `World.dispose`.
- **Core:** a small new module (like `helm.ts`) giving the stern path from `pointAt`, a pivot per
  bow and the config, and the band outline from a pose; `LockRun` (already 336 lines) exposes
  `pivotAt(bow)`, the stern path and the eased wake strength. Keep the eased strength in core: it
  runs on game time, as `helm` does, so sped-up QA and held bench stills behave.
- **Water width:** the half-width per sample is written inline in `CanalWater.update`
  (`waterMesh.ts:270-285`), and again for lock, exit and feeder. If the overlay is clamped, pull
  it into one function both use.
- **Config:** `boat.wake`, `boat.wakeLength`, `boat.waterline`, `look.boatTrimRed`,
  `look.boatTrimOchre`, plus panel rows. Every tunable number belongs in config, so the wake's
  foam colour, V angle and band width should be constants in the view or settings, decided in the
  studio.
- No Activity, undo change, build queue or CLEARABLE_KINDS. `Game` need not change.

## Look-dev

- New looks for the studio: the band, the wake, the two paints, the wet rudder. A new subject
  (say `wake`) in `src/studio/subjects.ts:170-190`; the `boat` scene (`src/studio/boat.ts:24`)
  already has waiting in the lock (shut and open), from each side, above, and `game-default` (70)
  and `game-closest` (8) cameras, and picks up the paint with no change.
- Under way needs a straight and a bend. `country`'s water is a straight line; `dugCountry` with
  `canalLine` in `src/studio/land.ts` has a curved canal and `fullWater` (`land.ts:199`). The wake
  builder should take a `pointAt`-style function (or a ready stern path), so the studio can draw
  it with no `LockRun`. Add a camera at the follow distance, 34, as well as 70 and 8, and one from
  astern.
- The studio floats the boat at `MEADOW + 0.02` (`boat.ts:13`), 0.02 higher on the water than the
  game does.

## Performance risks

- **Count:** one band and one wake per map; two or three trim meshes on the boat (+1 draw, +1
  shadow draw and +1 hidden shimmer shell each, a handful of triangles).
- **Every frame while under way:** the stern path. Each pose calls `pointAt` twice and `pointAt`
  scans the track linearly (`lockRun.ts:248`, `SAMPLE_SPACING` 0.5, hundreds of points, grows
  with the canal). Some 30 to 40 wake samples are fine; many more, or also calling
  `LockRun.pivot` per sample (it rebuilds the narrows list each call), is not. Cache stern points
  on a grid of `b` (cleared on the same key as `Softening`), or binary-search the distances.
- Reuse fixed, preallocated buffers, as the water does. Do nothing when closed or strength is 0.
- **Fill cost** (iPhone, SwiftShader): two small transparent strips are cheap. Doing the band and
  wake inside the water shader instead would be on the water by construction (no clipping, no
  sorting), but costs a loop over path points on every water pixel of the map: not advised.
- The foam's broken pattern should use the soft noise texture, keyed to distance along the track,
  so it stays put on the water and doesn't crawl. Thin lines (under 1 px on a phone at 70) will
  shimmer: give them soft edges and width.
- Bench view `canal` (`src/bench/views.ts`) has the boat half-way to the dock, under way, so it
  measures the wake; use `npm run bench` before and after.

## Build notes

- The owner chose the waterline as shade on the **water** plus a wet edge on the oak rudder,
  because the hull is already tar black.
- The wake should be faint, broken foam, just visible from the default camera (see verdict 9: also
  judge it at 34).
- Prefer deriving the wake from the boat's track over keeping history (verdict 1 says it can).
- Draw order: water 2, overlay between 2 and the shimmer's 10, `depthWrite: false`, height the
  water's (`level + 0.02`) plus a hair (about 0.005). A `ShaderMaterial` is skipped by the shimmer
  anyway, but stay out of `boat.group` for picking.
- Lift the overlay only a hair: a higher one shows over the bank's waterline.
- When the lock closes, the level sinks over `water.drainTime` (4 s) and the boat fades in 0.6 s;
  take the height from `lockRun.profile().level` while there is a profile, else `map.H`.
- AC-30's game screenshots: `qa/playthrough.spec.ts` already shoots the quay and a sharp bend
  (near line 986, default and close).
- Tests that need updating: world AC-5 mesh list, liveColours `USES`, `tests/cargoBoat.test.ts`
  for the trim. `new CargoBoat()` size tests (AC-8) stay right only if nothing but the boat is
  in its group.

## Code map

- `src/core/boat.ts` `e953b3dd5eb1` the boat's distance, fade and phases
- `src/core/boatPose.ts` `9241e4558189` pose from the track
- `src/core/boatTrack.ts` `026d0b755397` the wide turn at the dock
- `src/core/helm.ts` `40ac164798f1` rudder angle
- `src/core/hull.ts` `8b9567358bd6` plan outline and hinge
- `src/core/softening.ts` `e3454397af46` pivot near tight places
- `src/core/narrows.ts` `440a679dbca7` gate and bridge openings
- `src/core/lockRun.ts` `c1c64f300d70` the run: track, pose, pivot, rudder, water profile
- `src/core/lockGates.ts` `af2c41088183` gate measurements
- `src/core/water.ts` `2d85bc34dc0b` water level, fill and drain
- `src/core/config.ts` `f4d25acc7358` settings and Copy config
- `src/core/mapgen.ts` `7e765e52e526` sample spacing, straight supply and outflow canals
- `src/core/retaining.ts` `3133412c6d2c` `wallOffset`
- `src/core/game.ts` `6f23718e27d6` camera focus from activities
- `src/view/boatView.ts` `78c9ab6b0473` places the boat
- `src/view/cargoBoat.ts` `d61bf30af77a` the boat model
- `src/view/waterMesh.ts` `4ab53a880f3a` water material and widths
- `src/view/world.ts` `2645988f98e0` views, picking, shimmer targets
- `src/view/shimmer.ts` `2f22bbff1be8` hover shells
- `src/view/view.ts` `42f87526f4a2` the View interface
- `src/view/structures.ts` `fa1a5cfdac2f` lock walls and gates
- `src/view/masonry.ts` `c9d11007a718` stone banks and quay
- `src/view/cloudShade.ts` `983ef827ac70` cloud shade uniforms and GLSL
- `src/view/sunlit.ts` `57d4e96e2402` lit materials under cloud shade
- `src/view/cameraRig.ts` `c858241c4c7a` default and follow distances
- `src/main.ts` `456c83e9ee60` pixel ratio, camera tracking
- `src/ui/panel.ts` `bdd45eab953f` panel rows
- `src/studio/boat.ts` `af4aa4c85bcd` boat and rudder studio scenes
- `src/studio/land.ts` `159561613dd3` `fullWater`, curved canal
- `src/studio/subjects.ts` `b8065577d6c5` studio subject list
- `src/bench/views.ts` `6be679f79b6a` bench views
- `qa/playthrough.spec.ts` `132c8d791b7c` QA screenshots
- `tests/world.test.ts` `176fc4f6f19c` picking, shimmer, mesh list
- `tests/cargoBoat.test.ts` `d5fb288c90a0` model tests
- `tests/liveColours.test.ts` `ea8c1539e45b` live colours
- `tests/fingerprint.test.ts` `1d2c5c23497a` state dump
- `src/core/wake.ts` `b234f8055c41` stern path and band outline
- `src/view/boatWater.ts` `b2f43aa5cf6d` draws the band and wake
- `src/studio/wake.ts` `534093f87cbc` the wake studio subject

## Stages

1. **Studio** (AC-27, first half of AC-30), branch `claude/pensive-faraday-lanjde`: built, waiting
   for the owner's review of the `wake` studio sheet. After approval: commit it as
   `docs/studio/wake.jpg`, run `npm run qa:play`, tick AC-27, open the PR.
   - `src/core/wake.ts`: `sternPath` (points on a fixed grid of the bow's distance, so they stay
     put) and `waterlineRows` (the band's cross-sections, rudder swung).
   - `src/view/boatWater.ts`: `BoatWater` draws both from a `BoatOnWater`; its group stays outside
     `boat.group` (no picking, no shimmer). Looks are the `WATERLINE` and `WAKE` constants.
   - `src/studio/wake.ts`: the subject. New settings `boat.wake`, `boat.wakeLength`,
     `boat.waterline`, `look.boatTrimRed`, `look.boatTrimOchre` are in config and the panel.
   - Owner's review, 2026-12-31: the wake starts either side of the rudder (`sternPath` follows the
     stern post, `HINGE`), with no froth and very little foam. The spec says so now.
   - Also from the review: a bow ripple (AC-31, `bowRipple`) and stirred water behind (AC-32).
     Stage 2 must call `BoatWater.stir(time)` each frame, and keep both on the water. AC-31 and
     AC-32 stay unticked until then.
   - Also from the review: bank swells (AC-33). The water's vertex shader raises its edge points
     (`aSwell`, five points across the ribbon) from a small map, `rippleMap` (`src/view/ripples.ts`),
     which `BoatWater.set` stamps from `BoatOnWater.banks` (setting `boat.wakeLinger`). Stage 2 must
     `rippleMap.clear` round the boat each frame, give each bank point its water half-width and
     seconds since the stern passed, which needs core to remember when, and run the bench.
2. **World** (AC-22 to AC-26, AC-28, AC-29, second half of AC-30): not started. Needs a `View` in
   `World` feeding `BoatWater`, an eased wake strength and cached stern path in `LockRun` with
   `pivotAt(bow)`, and keeping every vertex on the water (verdict 4), which `BoatWater` does not yet
   do. Use water height `level + 0.02`, not the boat's float height.
