# Audit findings: boat-and-completion

- Spec: specs/systems/boat-and-completion.md (draft, with the uncommitted edits of 2026-12-30)
- Date: 2026-12-30
- Commit: 1745e64a48db2ed66b8079190b90ef3ec19110d4

Units are world units. Heights are over the water (the lock level, `map.H`) unless said otherwise.
A person is about 1.36 tall (`src/view/people.ts:118`). Geometry and timing figures were worked out
by hand from the constants in the code, not run.

The spec as audited: a boat 6 x 1 whose stern waits in the supply canal; gates at **today's
speed**, clear by the time the bow reaches them; **no mooring**, the boat passes the dock at steady
speed and **steers wide** at an angled corner; completion and cheering when the bow reaches the
dock; `boat.delay` measured from the bow; `boat.bowClearance` 0.2 ahead of the bow;
`boat.unloadTime` gone; AC-15, no heading jump at the dock corner.

## Stages

| #   | Stage                                                                                                        | ACs                        | State                               |
| --- | ------------------------------------------------------------------------------------------------------------ | -------------------------- | ----------------------------------- |
| 1   | The new model in the studio                                                                                  | 8                          | finished: sheet approved 2026-12-30 |
| 2   | Into the world: settings, placement by two track points, waiting and stopping by the bow, passengers removed | 1, 2, 5, 9, 10, 11, 12, 13 | finished                            |
| 3   | No mooring: passing the quay, fading before the edge, completion, full run                                   | 3, 4, 6, 7                 | to do                               |
| 4   | Steering wide at the dock corner, final QA                                                                   | 15, 14                     | to do                               |

What stage 3 needs to know (sections 1 to 12 below describe the code before stage 2):

- `Boat.s` is now the **bow's** distance along the track. It waits at `LOCK_BOW` (2), and `moving`
  says whether it is under way (creaks use it). The middle is `s - boat.length / 2`.
- `LockRun.pointAt` runs straight back behind the lock for `s <= 0`; `LockRun.boatPose` places the
  boat by `poseOn` (`src/core/boatPose.ts`): points a third of its length before and behind the
  middle.
- `boatStopDistance` returns the bow's limit, the clearance short of a canal's end too. Mooring still
  exists: `moorDist` (bow distance, the middle at the dock) is in the run's snapshot. Stage 3 removes
  it, the `moored` and `departing` phases, `unloadTime`, the shift toward the quay
  (`MOOR_SHIFT` in `src/view/boatView.ts`) and the camera and cheering's use of the phases.
- The boat is drawn by `BoatView` over `CargoBoat` (`src/view/cargoBoat.ts`), which scales to
  `boat.length` and `beam` and never rebuilds. `BoatModel` and the passengers are gone. Sheets in
  `docs/studio` of the bridge subjects still show the old boat.
- `tests/world.test.ts` "boat-and-completion AC-5" asserts cheering in `moored` and `departing`.
- village-and-people, bridges, look-and-feel, specs/README and README.md are updated for this stage;
  towpath AC-19 and the mooring text in `qa/playthrough.spec.ts` are stage 3's.

## Verdicts

| #   | Assumption                                       | Verdict                                               |
| --- | ------------------------------------------------ | ----------------------------------------------------- |
| 1   | 6 x 1 fits, waiting with its stern in the feeder | Holds                                                 |
| 2   | It takes the tightest bend without overhanging   | Holds, with a large margin                            |
| 3   | It goes under every bridge, mast included        | Holds; margin on a tight bend depends on placement    |
| 4   | New `length` and `beam` can drive it all live    | Wrong today: separate constants, stop frozen at open  |
| 5   | Only looks rely on the passengers                | Holds                                                 |
| 6   | AC-9 and AC-11 are attainable and testable       | Holds (AC-11 trivially)                               |
| 7   | Today's gates are clear before the bow arrives   | Holds, by 0.39 at least with rounded ends             |
| 8   | Fade, shimmer and picking work on any model      | Holds for a fixed model; live rebuild breaks shimmer  |
| 9   | Passing without stopping is a contained change   | Holds; `docked`, camera, creaks and tests need rework |
| 10  | Steering wide keeps off quay and lining          | Holds to about 50 (quay side) and 70 degrees          |

### 1. Sizes and the lock

Present boat (`src/view/structures.ts:100-154`): length 3.2 (z ±1.6, bow +z tapered to a quarter
width), beam 1.2 (bottom 0.98), hull 0.5 high, origin at the hull bottom. Draught `BOAT_SINK` 0.13
(`structures.ts:96`). Gunwale 0.37 over the water, cabin roof 0.99, chimney top 1.37 (1.40 at the
top of its bob).

Lock (`structures.ts:29-90`, lock-local, +z downstream):

- Side walls' inner faces x ±1.70; capping beams (0.68 to 0.84 up) narrow that to ±1.56. Walls run
  z -2.4 to 2.4.
- One pair of gates, at the downstream end z 2.2; inner face 2.09 (top timber 2.05). Through the
  open gates the clear width is about 2.2 (leaves swung 1.35 rad stand at about x ±1.12).
- Inner length 4.45 (walls' back end to the gate face). The back is open: the lock model is side
  walls, cappings, flags, posts and floor (top -0.99, to z -2.3) plus the gates
  (`structures.ts:42-64`); the ground is one bed through chamber and feeder
  (`src/core/site.ts:50`). Water runs on at the same level (`H + 0.02`, `waterMesh.ts:306-335`),
  narrowing from 3.3 wide to 2.74, between stone banks with faces ±1.45 (lip ±1.39,
  `src/view/masonry.ts:26-30`) from z -2.2.
- The feeder is straight on every seed by construction (`src/core/mapgen.ts:319-335`), to the map
  edge 15.3 to 18.3 behind the lock centre.

A 6 x 1 boat with its bow at z 2.0 has its middle at -1.0 and its stern at -4.0. Nothing is in the
way. Today the origin waits at the lock centre, track distance 0, never negative
(`src/core/lockRun.ts:204-212`).

### 2. Bends

- Tightest dug bend: `canal.minRadius` 5 (`src/core/config.ts:223`, held by `steerStep` and
  `arcStep` in `src/core/routePlanner.ts:104-158`). Panel range 2.5 to 15. Outflow and feeder are
  straight; the guaranteed route is a gentle bezier that arrives along the dock's heading.
- Water half-width at the surface 2.75 (`edgeOf`, `src/core/earthworks.ts:64`), drawn 2.675, 2.56
  at the hull's bottom. The towpath verge starts at 2.75, its track runs 3.05 to 4.65.
- At R=5, a 6 x 1 boat's ends reach at most 1.27 off the centre line. Length could be about 10.
- Today the boat is placed by **one point and one heading**, the current 0.5-long segment's
  direction (`lockRun.ts:204-233`, `world.ts:326-350`). The heading steps 5.7 degrees every 0.5 on
  a tight bend, so a 6-long boat's ends would jump 0.3.

### 3. Bridges and placement

Arch at defaults (`src/core/bridgeShape.ts:76-132`): crown offset u=+0.6 toward the towpath, half
span 2.1, springing 1.9, radius 4.66, centre -2.26. Lane crown 2.65. Underside:

| u (off the canal's centre, towpath positive) | 0    | -0.5 | -0.8 | -1.0 |
| -------------------------------------------- | ---- | ---- | ---- | ---- |
| arch over the water                          | 2.36 | 2.27 | 2.19 | 2.12 |

Less 0.05 clearance (the test's margin) and 0.03 bob: **mast top about 2.25 on the centre line,
cloth at u ±0.5 about 2.15**, off-centre stovepipe at u ±0.8 about 2.1. A mast at 1.8 and stovepipe
at 1.5 are easy.

Width: bridge hole half-width 1.5 (`bridge.channel` 3), banks easing in over 3.5 beyond the
bridge's half-width 1.6 (`pinchAt`, `bridgeShape.ts:170-200`), straight along the bridge's axis. A
bridge can stand on a curved canal (`bridgeSites`, `src/core/pathCrossings.ts:207-240`, only
prefers straight). Worst reach from the centre line in the hole, 6 x 1 at R=5, by how it is placed:

| Placement                                         | Inward | Outward | Margin to 1.5 |
| ------------------------------------------------- | ------ | ------- | ------------- |
| Middle on the track, heading along the tangent    | 0.50   | 1.27    | 0.23          |
| Heading between track points 2 either side        | 0.89   | 0.92    | **0.58**      |
| Heading between track points 3 either side (ends) | 1.37   | 0.52    | 0.13          |

With track points ±2, the boat's middle sits at their chord's midpoint. That is also smooth (no
heading steps) and best at the dock corner. Under the tangent rule the greatest length is 6.9.
Whether seeds 1 to 12 have a bridge on a tight bend was not run; a player's line can.

### 4. Hull length today

- Nothing derives from a hull length. The hull is literals (3.2); `boat.bowClearance` 1.8 is
  measured from the boat's middle (half length plus 0.2), panel label "Bow length (stops short)"
  (`src/ui/panel.ts:90`). `boat.minDepth` 0.6 is the water depth, as a share of `canal.depth`, that
  counts as deep enough (`src/core/water.ts:120-144`).
- The stop distance is computed once, in `LockRun.open`, and stored (`lockRun.ts:108-129`,
  `boatReach`). The spec (AC-13) now asks for the new length "from the next opening of the weir",
  which this gives.
- But the **waiting place** also depends on length, and is in use while the weir is closed. See
  Conflicts.
- `BoatModel` is built once with no config (`world.ts:67`) and `World.dispose` (`world.ts:308-324`)
  does not dispose it.

### 5. Passengers

Only drawing and tests depend on them. To remove:

- `src/view/world.ts`: import, `DECK_SPOTS` (41-45), field, construction (135-136), the view entry
  and `updatePassengers` (357-400) with its two `updateMatrixWorld` calls.
- `src/view/people.ts`: `PASSENGER_SPOTS`, `PASSENGER_FOLK`, `createPassengers` (163-181). Keep
  `quayEdge` (the dock crowd uses it). `bargee` in `PersonKind` seems unused.
- `tests/world.test.ts:213-346` (keep the cheering test, rewritten, and the retaining wall test at
  348); `tests/pathBridgesRun.test.ts:101-148` (`laden`, `DECK_SPOTS`).
- e2e, fingerprint and studio subjects have no passengers. No passenger sounds.

### 6. AC-9 and AC-11

- Testable in Node: `BoatModel`, `World` and `LockStructure` already run there. AC-9: step the gates
  and boat together and compare the model's vertices with the leaves, walls and lining. AC-11: place
  it along an R=5 arc made with `arcStep` and measure distance from the polyline against `edgeOf`.
- AC-11 cannot fail at this size (margin 1.5).
- Vertex sampling: a long one-piece plank has vertices only at its ends, so the bridge test's zone
  filter (`pathBridgesRun.test.ts:139`) could miss its middle. Subdivide long parts, and widen its
  `b.i ± 6` window to about ± 10.

### 7. Gates

- Today: `open += (target - open) * (1 - e^(-1.6 dt))`, angle `1.35 * open`
  (`structures.ts:75-81`). A rate, not a duration: 63% at 0.63 s, 90% at 1.44 s, 95% at 1.9 s,
  never quite 100%. Frame-rate independent, on the view's `dt`.
- Start: bow at track 2.0, `delay` 3, so the front must reach 5.0. The front covers the first 3 (to
  the first sample) in 0.05 s, then 9.5 per second: **the boat starts at 0.26 s**, and its bow is at
  `2.0 + 3.5 (t - 0.263)`.
- The leaves leave the 1-wide lane (about 0.92 rad) at **0.72 s**, while the boat is moving, but run
  downstream ahead of it. Smallest gap between leaf face and bow, for ends rounded to the full half
  beam: **0.39**, at about 0.65 s (0.69 at 0.4 s, 0.56 at 0.5 s, 0.43 at 0.6 s). With a nearly
  square bow (corner radius 0.2) about 0.15 to 0.2; a dead square corner would just touch (-0.03).
- Shut, the faces are at 2.05 to 2.09, so the waiting bow (2.0) has 0.05 to 0.09.
- The margin depends on default `delay`, `frontSpeed` and `boat.speed`.
- Gate sound and code are unchanged.

### 8. Fade, shimmer, picking

- Fade: `setAlpha` sets opacity on the model's own materials, all `transparent`
  (`structures.ts:105-146`). Any new materials must be the model's own (the shared ones in
  `materials.ts` would fade the lock too) and registered. With an open hold, parts inside show
  through mid-fade; shadows stay full until the boat is hidden at alpha 0.01.
- Shimmer (`src/view/shimmer.ts:56-88`) wraps every `Mesh` found **when `World` is built**, sharing
  its geometry; it skips `InstancedMesh` and `ShaderMaterial`. A model rebuilt live loses or keeps
  stale shells: rebuild the lock shimmer too, or update in place (AC-13 asks for the shimmer).
  Barrels must not be instanced. Rim glow on many small flat parts may look busy.
- Picking (`world.ts:257-290`) ray-tests the group's triangles, so any model works. Thin parts are
  hit only on their own outline. Single-sided sheets (cloth) miss from behind. The open hold needs
  a floor.

### 9. Passing the dock

What hangs on the mooring stage today:

- `src/core/boat.ts`: phases `moored` and `departing`, `unloadT`, `moorDist`, `unloadTime`.
  `arrived` flips on reaching `moorDist` and should stay, without stopping.
- `lockRun.ts:119` clamps `boatReach` to the dug end when connected: remove it. `docked`
  (`lockRun.ts:238-245`) is `s >= boatReach`, which would then mean "at the map edge": redefine it
  as `arrived`.
- `onDocked` fires on the `arrived` flip (`lockRun.ts:176`), so `game.completed`, the chime and the
  banner (`main.ts:115-119`, 7 s) follow unchanged.
- **Column of light and seal do not wait for completion**: they follow `site.connectedToDock`
  (`src/view/guideState.ts:47`, `surveyGuide.ts:424-446`, `surveySheet.ts:99`), so they change when
  the canal joins, before the weir opens.
- Camera: `LockRun.focus` follows the boat once `s > 0.5`, else the front; it needs adapting to a
  negative waiting distance. It goes on following to where the boat vanishes.
- Creaks: `main.ts:541` plays them while `s > 0 && alpha > 0.5`, a stopped boat included. With a
  negative start it needs a "moving" state.
- Cheering: `world.ts:202-205`, `moored || departing`; becomes "arrived and not gone".
- `config.ts` and `panel.ts:92` `unloadTime` (a saved value is ignored by `mergeConfig`).
- Tests: `tests/boat.test.ts` "Boat at the dock" (55-155); `game.test.ts` 340-351, 612-622,
  1029-1096, and every `docked` assertion; `lockRun.test.ts` 14-30 ("moors the boat there once");
  `activity.test.ts:55-75`, `clock.test.ts:33-52`, `pathBridgesRun.test.ts:50-70`;
  `world.test.ts` 292-332.
- e2e (`e2e/sandbox.spec.ts:47-57`) waits for `docked` then shoots; it works if `docked` means
  arrived.
- QA (`qa/playthrough.spec.ts:546-585`): step text "moors ... passengers walk ashore" and its
  comment; the screenshot after `docked` and a pan catches a boat already past the quay, and "Watch
  for eight seconds" finds it gone. For AC-14's "passing the quay", wait on `boatS` near the dock.
- Fingerprint: nothing.

**Cheering time.** From the bow at the dock until it has gone with the bow at the map edge:
`outflow / 3.5`. The outflow is 15.2 to 18.3 long for any seed (B at x=50, edge 63.75,
`mapgen.ts:343-355`), so **4.4 to 5.2 s** on seeds 1 to 12 (per seed not run). Today about 8 s
(3.5 unloading and 4.6 leaving). With a 2.5 fade the boat is at full opacity for 3.6 to 4.5 s after
its bow passes the dock. The banner outlasts it. Completion fires when the middle is 3 short of the
dock.

### 10. The dock corner

- **Guaranteed routes:** the bezier ends along the dock's heading (`mapgen.ts:356-361, 441`), so the
  dug canal arrives within a few degrees. Seeds 1 to 12 were not run.
- **Player routes:** any angle. The dock point lies on the line from the bezier's control point, so
  `dockDir` is 26 to 41 degrees off east. A straight approach from the lock arrives about 16 to 52
  degrees off, one from the side away from the hill more. So 30 to 70 degrees is normal for any
  route but the hill-side one.
- **Worst:** about 130 degrees. `canDig` (`routePlanner.ts:53-77`) keeps 2.25 off the outflow from
  3 past the dock, nothing off the quay; `room.ts:127-128` drops the outflow check within 8 of the
  dock.
- **On the centre line** (why it must steer wide): the lining is crossed past about 45 degrees with
  the heading taken between track points 2 either side (30 with ends on the track, 15 as today),
  and from the quay's side the canal's middle itself runs under the quay past about 25.
- **Sides:** `quaySide` is `src/core/quayLink.ts:16`. On seeds whose hill route bulges toward +z, a
  straight approach comes from the quay's side; on the others from the far side. About half each.
- **Junction kink:** the track is `[...dug, ...outflow]` (`lockRun.ts:96`), and the dug end may be up
  to 2.5 from the dock in any direction (`OUTFLOW_CONNECT`). The segment from the end back to
  outflow sample 0 can point sideways or backwards, giving a jink or reversal. A snapped line ends
  within 0.5, so it is usually small. The wide curve should replace these samples.

### 11. Steering wide

**The water**, measured from the dock point, x downstream, y toward the quay:

- Upstream (x < 0): the dug canal, 2.75 either side of its line at the surface; no lining.
- Downstream (x > 0): the outflow is cut as wide, but its stone leaves **±1.39** (wall ±1.45, coping
  outer 2.25, 0.12 to 0.2 up), starting square at x=0 (`masonry.ts:22-101`).
- Quay (`masonry.ts:145-176`): fenders' face y 2.1 (x to ±2.9), cap 2.15 at 0.34 to 0.46 up (x to
  ±3.65), body 2.3, bollards 2.65, lamps 5.0. The canal and water run under it.
- So a 1-wide boat's middle line must keep: y ≤ 0.89 either way for x ≥ 0; y ≤ 1.6 beside the quay
  (-3.65 < x < 0); within 2.25 of the dug canal's line upstream.

**The curve:** leave the dug line in an S-bend toward the outside of the corner (up to about 2),
then one arc of radius R ending on the outflow's axis at the dock point. R about 6 to 7 from the
quay's side, about 3 on sharper turns from the far side. The turn starts about 5 and the S-bend
about 11 before the dock.

**Limits**, hull 6 x 1 with rounded ends:

| Method                                           | Quay's side  | Far side     |
| ------------------------------------------------ | ------------ | ------------ |
| Centre line, heading between points ±2           | about 25     | about 45     |
| Wide curve, same ±2 placement (the simple build) | **about 50** | **about 73** |
| Any rigid motion through the water (upper bound) | about 57     | about 78     |

- **Worked by hand**, not run (the auditor cannot run scripts): the arc and S-bend geometry, with
  the constraints above checked at chosen boat positions, at 45, 50, 55, 60, 70 and 75 degrees. The
  limits between those are interpolated, to about ±5 degrees. Assumes a straight dug canal for the
  last 11, its end at the dock point, and no bridge there.
- At 50 from the quay's side the hull has nothing to spare at the quay's upstream end.
- **For the acceptance criterion:** 45 from the quay's side and 70 from the other.
- **Share of angled routes clear** (assuming arrivals spread evenly over 30 to 70, half from each
  side): about 70% at 45/70, 75% at 50/70. An estimate; no routes were sampled. Guaranteed routes
  (near 0) are clear.
- **Past the limit:** from the quay's side the hull clips the fenders and cap by a few tenths at
  60, about 1 at 65 and nearly 2 at 70, through the bollards and near the crowd; at 90 and more the
  canal itself is under the quay. From the far side the hull rides a few tenths over the lining's
  upstream end at 80 to 90; nothing else is there.
- **A bridge near the dock:** the village path keeps 9 from the dock (`src/core/villagePath.ts:99`),
  so a player's bridge can stand that close, its hole reaching to 7.4, inside the S-bend. The offset
  there must stay under about 0.9, which cuts the limits to roughly 35 and 55 (estimate). On the
  guaranteed route the crossing is 14 or more out (`villagePath.ts:174`). AC-10 should run the
  boat's track, not the canal samples.
- **Building it:** a pure function making a separate **boat track** from the canal samples, worked
  out in `LockRun.open`, only when the water reaches the dock. Leave canal samples, water, ground
  and towpath alone. The boat's track is about 1 longer than the canal's, so it needs its own
  distances: completion is the bow reaching the dock point on that track. The fill front stays on
  canal distances (the boat is far behind it there). Stop distance is unaffected, as a boat that
  stops short uses the centre line. `WaterProfile.dist` and QA's bridge distances
  (`main.ts` `points()`) stay canal distances.

## Conflicts

- **Steering wide has no acceptance criterion:** AC-15 asks only for no heading jump. "Keeps off
  the quay and the stone lining where there is room" needs angles (section 11).
- **Known limit "at a sharp angle"** is better given as those angles, 45 and 70, which ordinary
  player routes can exceed from the quay's side; and a bridge within about 12 of the dock lowers
  them.
- **"Stops ... where the dug canal ends"** is new behaviour: today a wholly wet unjoined canal
  sends the boat's middle to the last sample (`water.ts:137`). The clearance must apply there too;
  without it 3 overhangs and the boat grounds.
- **Cheering** is shorter than today (section 9); the spec's "until it has gone" allows it.
- **Track distance:** `Boat.s` starts at 0, never goes back, and `pointAt` returns the lock centre
  for `s <= 0` (`lockRun.ts:204-212`). The waiting middle is at -1. Both need changing.
- **Fade:** `boat.ts` fades over the 2.5 before the track's end by the boat's middle; it must end 3
  sooner.
- **Other specs:** `village-and-people.md:55` and AC-5; `bridges.md:157` (with a stale "today the
  passengers clip the arch"); `look-and-feel.md:84-86`; `towpath.md:88, 225-226` (its decision at
  line 295 is history); `water-and-lock.md`; `specs/README.md:34`; `game-spec-v0.1.md:77, 174`
  (mooring dock, low-poly boat; the newer spec wins). The spec's "What this replaces" covers all but
  the original spec. Also `README.md:42`, `qa/playthrough.spec.ts:552-556`, comments in `boat.ts`
  and `config.ts:39`, a changelog line.

## Already there

- Wait, follow the front, stop for shallow water, leave along the outflow, fade over the last 2.5,
  return on closing (`src/core/boat.ts`); AC-4, AC-6, most of AC-1 to AC-3.
- Completion once, chime, banner; column of light and seal (on joining); creaks and hush
  (`src/ui/audio.ts:60-80`, `src/main.ts:538-542`).
- Cheering is the dock crowd's own (`world.ts:182`).
- Slow bob, roll and pitch (`structures.ts:147-153`, `BOAT_SWAY`).
- Hover and click on the boat as the weir (tests `world.test.ts:35-64, 194-210`).
- Haze, cloud shade and light: `sunlit()` (`src/view/sunlit.ts:33`). `brushedMaterial` adds dabs.
- Bridges AC-5 is tested on seeds 1 to 12 (`pathBridgesRun.test.ts:113`), so AC-10 extends it.

## Seams

- **No** new `Activity` (`LockRun` is it), undo change, build queue item or `CLEARABLE_KINDS` kind.
- **Config:** `boat.length`, `boat.beam` in `Config.boat`; `look.boatHull`, `boatTimber`,
  `boatCloth`; rows in `src/ui/panel.ts` (sliders near 88-92, colours near 79-94). Remove
  `unloadTime`.
- **View:** move the boat out of `structures.ts` into its own module implementing `View`, taking
  the config, owning placement, rebuild on change and `dispose`. `World.placeBoat`
  (`world.ts:326-350`) moves with it; `boatShift`, `MOOR_SHIFT` and `quaySide` go. Keep an outer
  group (position, heading) and an inner one (sway): `pathBridgesRun.test.ts:80` uses
  `children[0]`. Keep `BOAT_SINK`, `BOAT_SWAY` exported (`src/studio/bridges.ts:17`).
- **Core:** `LockRun` adds `length/2` to the clearance, measures `delay` from the bow, allows track
  distances behind the lock centre (straight back along `lock.dir`), and can give the two track
  points for placement. A pure "boat pose on a track" function there makes AC-10, AC-11 and AC-15
  testable without Three.js. `water.ts`'s `boatStopDistance` keeps its parameters.
  `tests/game.test.ts:378` reads `bowClearance`.
- **Game** has no reason to grow.
- Fingerprint does not record the boat or `LockRun` (`tests/fingerprint.test.ts`).

## Look-dev

A new look, so it goes to the studio first. The studio's `boat` subject (`src/studio/boat.ts`) was built from these pieces:

- Water: `waterScene` (`src/studio/land.ts`), `fullWater` as used in `src/studio/bridges.ts`.
- Under a bridge: `country` and `addBridges` in `bridges.ts` (not exported); the bridge scenes
  already float a `BoatModel` (`bridges.ts:147-151`), so their sheets in `docs/studio` change.
- Figure for scale: `Person` (`src/view/people.ts`).
- In the lock, gates open and shut: no studio scene draws `LockStructure`; it needs one, with land
  or a cut so the water, walls and supply canal read.
- Both sides: the stock cameras (`src/studio/stage.ts`, `CAMERAS`) are front, three-quarter, above
  and two game views; the subject needs its own `cameras` for each side.
- **Water and the open hold:** the lock and canal water are flat sheets drawn through the hull
  (`src/view/waterMesh.ts:308-350` for the lock), not cut round it. The hold's floor must be at
  least about 0.25 above the hull bottom (0.13 draught + 0.02 lift + 0.03 bob + 0.045 pitch at the
  ends), or water shows inside. Check this on the sheet, on water.

## Performance risks

- One boat per map. Today 4 meshes, about 80 triangles, 4 draws plus 4 in the shadow pass.
- A detailed boat merged by material: about 6 to 8 draws, doubled by shadows and again while
  hovered; a few thousand triangles. No concern, SwiftShader included, if parts are merged and not
  left one mesh per plank. Shadow map 2048 over the whole map (`src/view/lighting.ts`): thin mast,
  tiller and rails may shadow poorly or shimmer.
- Geometry must be built on change only (compare length, beam, colours), and old geometry
  disposed. Colours can be set on materials without rebuilding.
- Existing per-frame cost that grows with canal length: `pointAt` calls `profile()`, which
  allocates two arrays of the canal's length, then builds two more (`lockRun.ts:180-233`); called
  several times a frame. Two-point placement should use one profile.

## Build notes

- **Owner's reference pictures** (attached to the spec session only, not in the repo):
  (a) a watercolour of Barton aqueduct with a long-cabined packet boat towed by two horses, and a
  sailing barge below; (b) an engraving of Worsley Hall with open barges, barrels in the hold,
  sheeted cargo, a small rounded-roof stern cabin with a smoking stovepipe, heavy upright stem and
  stern posts and bluff bows; (c) a photograph of a restored horse boat: black tarred hull, pale
  green canvas cloth forward, plank walkways, square wooden stands; (d) a view of Marple aqueduct
  with a packet boat; (e) an engraving titled "Barge": a long low hull, open hold with a hooped
  cover frame and upright side cloths, a low panelled cabin aft with a short chimney, a curved
  tiller and a very large rudder, towed by one horse. **The boat to build follows (b) and (e) most
  closely.**
- **Placement:** heading between track points 2 either side of the middle, position at their
  midpoint (sections 3 and 11), on the boat's own track near the dock. It meets AC-15 by turning
  over about 4 units of travel or more.
- `length` should be the overall length, rudder included, or the lock and stop sums are off.
- The shortest canal that lets the boat come clear of the gates is 8.4 (bow 0.2 short of the last
  sample, stern past 2.2). The initial stub ends 6 out, so there it moves part way out.
- `sunlit()` materials set `onBeforeCompile`, which `Material.clone` does not copy.
- `tests/liveColours.test.ts` is the pattern for testing live colours.
- `tests/world.test.ts:18-24` expects the boat's x at the lock centre and y at `H - 0.13`; x
  changes.

## Code map

- `src/core/boat.ts` `0370c8328d20` the boat's phases, distance and fade
- `src/core/water.ts` `2d85bc34dc0b` water reach and `boatStopDistance`
- `src/core/lockRun.ts` `3256cb123cc5` one run of water and boat; track points
- `src/core/game.ts` `5424ceb5301f` opening and closing the lock
- `src/core/config.ts` `18ca26cf45a6` settings and their merge
- `src/core/mapgen.ts` `7e765e52e526` lock, feeder, outflow, dock
- `src/core/site.ts` `ac094b847a12` canals carved into the ground
- `src/core/heightmap.ts` `5a75f41f3991` map grid size
- `src/core/routePlanner.ts` `6d6d14861d87` what the crew can dig
- `src/core/room.ts` `98c90a22f688` room for a line near the dock
- `src/core/pathCrossings.ts` `eff2a1de38ce` where bridges stand
- `src/core/bridgeShape.ts` `313a915f3c2e` arch and pinch
- `src/core/earthworks.ts` `c619bd9ddc27` water's edge
- `src/core/quayLink.ts` `07f6f7420078` quay side and arrival angle
- `src/view/structures.ts` `e16ed71de8c4` lock and gate models
- `src/view/world.ts` `e5bfbea344cc` picking, shimmer, crowds
- `src/view/people.ts` `a4bd1f2aaabf` villagers and dock crowd
- `src/view/masonry.ts` `c9d11007a718` outflow lining and quay
- `src/view/shimmer.ts` `2f22bbff1be8` hover shells
- `src/view/sunlit.ts` `57d4e96e2402` painted light
- `src/view/waterMesh.ts` `5fec08681240` water sheets
- `src/view/lighting.ts` `651851b1d52b` sun and shadows
- `src/view/guideState.ts` `7227c6639eae` connected state for the dock marks
- `src/view/surveyGuide.ts` `9aceb4c01bfe` column of light and seal
- `src/view/cameraRig.ts` `c858241c4c7a` camera following
- `src/main.ts` `0309a2f029e7` lock events, completion, audio
- `src/ui/panel.ts` `1672bbdd71d6` tuning rows, saved config
- `src/ui/audio.ts` `846663151051` boat and gate sounds
- `src/studio/bridges.ts` `b8e4c03d3ac1` bridge scenes with the boat
- `src/studio/stage.ts` `6a74cd59d60e` studio cameras
- `src/studio/subjects.ts` `b7471aa520ed` studio subjects
- `src/studio/land.ts` `586272e40c13` the studio water scene
- `tests/boat.test.ts` `4689f984f99e` boat phases
- `tests/water.test.ts` `9cbe27d0ba8d` stop distance
- `tests/game.test.ts` `10da3a2af290` full runs, deep-water stop
- `tests/lockRun.test.ts` `f156b815c457` lock run alone
- `tests/activity.test.ts` `5f00bb25d6d9` docking event
- `tests/clock.test.ts` `ce57c00b6a1d` docking at low frame rates
- `tests/audio.test.ts` `eac347691660` gate sound
- `src/core/villagePath.ts` `1a2b7f7a948e` how near the dock a bridge can stand
- `tests/world.test.ts` `af8c6392c80f` boat and shimmer tests
- `tests/pathBridgesRun.test.ts` `c8de6905b02c` boat under bridges
- `tests/fingerprint.test.ts` `1d2c5c23497a` state dump
- `tests/liveColours.test.ts` `d7e438ad7907` live colour tests
- `e2e/sandbox.spec.ts` `dddf1c884032` full run
- `qa/playthrough.spec.ts` `9e94d77fde68` QA expectations
- `README.md` `4a735d2d3603` player-facing text
- `src/view/cargoBoat.ts` `960954244424` the new boat model
- `src/studio/boat.ts` `7271dfe33d8a` the boat studio scene
- `tests/cargoBoat.test.ts` `a224ef8707a5` model size, colours, dry hold
- `src/core/boatPose.ts` `34ab9b034d88` how the boat lies on a track
- `src/view/boatView.ts` `a65971cd7e9c` the boat in the world
