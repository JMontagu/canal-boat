# Audit findings: bridges

- Spec: specs/systems/bridges.md (draft)
- Date: 2026-12-29
- Commit: 390339815aa8e5892a8f0b98ce0ac552907e3e33

From reading the code. Nothing was run: heights and lengths are worked from the source and the
spec's settings, and placement on the seeds is not measured.

## Stages

1. **Studio** (AC-14, studio part): built, waiting for the owner's review. No PR yet.
2. **In the world** (AC-1 to 5, 9, 11 to 13, 15, 16): planned.
3. **Three beats** (AC-6 to 8): planned. `BridgeModel.pose(t)` already shows any point of them.
4. **Survey paper and QA screenshots** (AC-10, AC-14): planned. `standingElevation` draws it.

For stage 2:

- `src/core/bridgeShape.ts` is the shape (crown toward the towpath, lane, soffit, pinch). Its
  `BRIDGE_DEFAULTS` move to a `bridge` config group, with panel rows; `maxGrade`, `buildTime`,
  `brickShare` and `look.brickColor` (`BRICK` in `bridgeModel.ts`) are still to add.
- The studio heaps ramps on to the shaped ground itself (`heap` in `src/studio/bridges.ts`), past
  the masonry's ends only, over the canal's cut. The game needs this in `earthworks.ts`.
- Crown lane 2.65 over the water, arch rise 0.5, springing 1.9, lane straight from 1.2 off the crown.
- Surfaces in one plane flicker: the lane clears the ring's stones by over 0.025 (tested), and the
  ramps' earth sits 0.05 under the lane at the masonry's ends. Keep both in the game.
- The ring is one mesh per stone, about 75 a bridge. Merge each course by material in the world,
  as a draw call each is too many under SwiftShader.
- At the studio review the owner moved the pinch to the end, with the ramps (`groundShare`), had the
  walls grow course by course and the frame struck timber by timber. The spec says so now. In the
  world the ramps and pinch follow `groundShare`, and `LineJob` need not narrow water early.
- Open: seen from well above, faint dotted stripes cross the lane. They go when the ring's stones
  are hidden, but not from depth range, shadows off the lane, lowering the ring 0.15 or a second
  lane layer. Cause unknown; look again in the game.
- A finished model draws itself joined, one mesh a material (19 draw calls with shadows, was 221
  for brick); `pose(t<1)` shows the pieces again. Stage 2 need not merge anything.
- The owner chose one warm orange-red brick for walls and ring (`BRICK` in `bridgeTextures.ts`);
  stage 2's `look.brickColor` should drive both.
- While building, show one solid wall per height, never stacked slabs (they speckle). To compare
  renders pixel by pixel, stop `cloudShade.update` first: drifting cloud shade swamps the result.
- The walls' joints have relief from a normal map worked out from each wall's heights (`RELIEF`). A
  bump map turned to black scales on steeply seen faces. Check in
  the game that it doesn't shimmer as the camera moves.
- Also asked at the review: a brick ring on brick bridges, parapet 1.0, and a dry canal while
  building (the game already builds before the water).
- The owner gave reference images: `docs/studio/reference/`.

## Verdicts

1. **Size at 1 in 3: holds.** Masonry 9, about 16 in all, crown lane 2.5. 1.6 of headroom would fit
   at about 17.1.
2. **1 in 2 "in one even slope with the hump": wrong.** The lane would come down to the springing at
   the abutments, leaving no room for the arch at the same headroom. See "The size sum".
3. **9 of masonry covers the arch, abutments and splayed wings: holds.**
4. **Boat and passengers: holds.** About 0.2 to 0.3 over the passengers' heads; tight only at the dock.
5. **Headroom 1.4: holds as decided.** 1.4 at the towpath's outer edge, about 1.65 at its middle.
6. **Pinch: holds**, but only with masonry. The grid can't draw it.
7. **Towpath under the arch: holds** on straight canal; about 0.94 wide on a tight bend. The end of a
   line works.
8. **Ramps on level land: the ramp code reaches down correctly, but doesn't work as it stands.** The
   canal's cut notches the lane at the towpath-side masonry end, the round heaps spill back over the
   banks, and the re-route's gradient check rejects ramps this steep.
9. **Cuttings, lifted bridges, cross slopes: hold.** Ramps do run down to the land, once they start
   at the lane's height and not at the water's.
10. **Placement: unclear.** Masonry is shorter than today, but level land gains ramps that are checked
    only against buildings. Map generation and the water are unaffected.
11. **Ramps rising in the third beat: holds**, a small change.
12. **Live config: holds, with real work.** `halfSpan`, `width`, `ends` and `grades` are stored.
13. **Build time: holds, with small changes.** The queue and the path have one rise time each.
14. **Paper drawing: holds.** The creases move, as the spec says.
15. **Material: holds.** "Seeds 1 to 12 include both" needs a test; it isn't guaranteed.

### The size sum

Today (`src/core/config.ts:300`, `src/view/masonry.ts:105-153`): 10.8 long is `2 * path.bridgeHalfSpan`,
abutment end to abutment end. 2.0 high is `BRIDGE.deck`, the lane over the pound's water level. No
parapet in 3D. The flat deck is 5.2 wide and falls about 1 in 1.4. The opening is a half-ellipse 3.8
wide and 1.5 above water (`ARCH`, `masonry.ts:115`).

The new hump: a parabolic crown up to `x = xt`, then straight at grade `g`, to land level with the
water. Lane `H - g*x²/(2*xt)`, then `H + g*xt/2 - g*x`. Whole length `L = 2H/g + xt`.

Distances from the canal's centre, towpath side positive: water -1.5 to +1.5, towpath 1.5 to 2.7 (no
verge). Arch and crown at +0.6, so the abutment faces are 2.1 either side of the crown. The towpath's
outer edge needs soffit `towpath.height + headroom` = 1.7 above water.

- `g` = 1/3, `H` = 2.5: `L = 15 + xt`, so `xt` 1 to 2 gives **16 to 17** (AC-16: 17). The lane at the
  masonry's ends (4.5 from the crown) is **1.17** up with `xt` 1, so each ramp is about 3.5 long.
- Arch: segmental, clear span 4.2, **springing 1.7** on upright abutment faces, soffit crown about
  2.2, rise 0.5, radius 4.7. With `xt` 1 the ring and earth get about 0.21 vertically at the
  tightest (1.5 from the crown); with `xt` 1.5 (`L` 16.5) about 0.3. Choose `xt` in the studio.
- 9 of masonry is 4.5 a side: 2.1 of arch, then about 2.4 for the ring's springing, abutment, splayed
  wing and pier. The offside end is 3.9 from the canal's centre, only 1.15 past the usual water's edge.
- The parapet (0.7) takes the top to about 3.2.
- **1.6 of headroom:** soffit 1.9, so the same arch 0.2 higher: `H` 2.7 (AC-16 allows 2.8), masonry
  9, **whole about 17.1 to 17.2**. AC-16 would need 17.5. The 1.55 figures would then fit.
- **1 in 2** with `H` 2.5 (`xt` 1): the lane 2.1 from the crown is `2.5 + 0.25 - 1.05` = 1.70, the
  springing itself; headroom under a 0.25 ring is about 1.15, against AC-4, and AC-1 forbids another
  arch. Fix: keep 1 in 3 over the arch and abutments (to about 2.5 from the crown) and steepen only
  outside them. That also gives a short bridge in tight places (about 12.3 in all).

### Boat and figures

- `BoatModel` (`src/view/structures.ts:96-152`): hull 1.2 beam and 3.2 long, roof 1.08 wide, chimney
  top 1.37 above water, roll 0.025 rad, bob 0.03. It follows the line's samples with no sideways
  offset (`LockRun.pointAt`, `src/core/lockRun.ts:204`).
- On a bend of `canal.minRadius` 5 a stern corner reaches about 0.82 from the centre line: 0.68
  clear in a 3 channel.
- **Passengers** stand on the deck while sailing (`src/view/world.ts:40-45`, `376-390`), 0.37 above
  water. With hats their heads reach about **1.8 to 1.9** (`src/view/people.ts:84-118`), against a
  soffit of about 2.15 over the canal's centre. The boat test (`tests/pathBridgesRun.test.ts:65-92`)
  checks only the boat model; AC-5 needs the passengers.
- **Dock:** moored, the boat shifts `MOOR_SHIFT` 0.85 toward the quay (`world.ts:47`, `341-350`),
  usually the towpath side, reaching 1.45: 0.05 from the ledge's edge.
- Adults are `1.36 * (0.92..1.06)`, about 1.46 in hats before scaling. Nothing walks the towpath today.

## Ramps

`rampAlong` (`src/core/earthworks.ts:591-611`) takes any top and grade, comes down until it meets
`groundAt`, below water or not, and so also handles falling and lifted land. `rampsTo`/`rampOf`
(`src/core/pathRamps.ts:71-118`) pass `s.level` as the top: pass the lane's height at the masonry's
end instead. `partRaised`, the footprint bands (`footprint.ts:180`), the hachures (`rampSlopes`), the
paper strip (`pathCutouts.ts:104`) and bare-earth colouring (`aHeaped`, `terrainMesh.ts:357`) then
work from the same heaps. What doesn't:

- **The cut notches the lane.** The ground is `min(heap, cut)` (`EarthField.settle`,
  `earthworks.ts:308-312`), and each sample's cut applies out to a fixed range: 5.4 on the towpath
  side on level land (track's far edge 4.65, plus 0.75), 3.5 offside. The towpath-side masonry ends
  5.1 out, where the cut holds the ground to about 0.6 against a lane of 1.17: **a step of about 0.55
  in the path** (AC-2). The `lift` layer overrides the cut, or the cut must skip ground past the
  masonry's ends.
- **Step edges beside ramps:** where a ramp's side crosses those ranges the ground jumps from the
  cut's height (about 0.5 to 0.8) to the ramp's.
- **Heaps are round** (`addRamp`, `earthworks.ts:421-440`): the top heap, 1.17 high, spreads
  `1.2 + 1.17 * embankRun` = 3.5 in every direction, back toward the canal to about 1 from the crown.
  The channel and track stay cut, but earth stands on the offside bank and either side of the
  abutments, outside what the wing walls can hold. Clip ramp heaps at the masonry's end. The wings
  retain nothing else: ramps are 2.4 wide on top (`rampHalf`) under a 3.2 lane.
- **Gradient check:** `rerouteProblems` (`src/core/pathReroute.ts:160-190`) measures the path's
  gradient **with the ramps** (`rampedLand`) against `path.maxGrade * 1, 1.3, 2` (0.167 to 0.333).
  Ramps at 0.33 pass only at the last try and at 0.5 never, so re-routes would fall to
  `spliceOverBridge`. Leave ramp stretches out of the check.
- **`fitRamps`** (`pathRamps.ts:120-151`): steepness is `path.maxGrade * STEEPER`; make it run from
  `bridge.grade` to `bridge.maxGrade`. Its length limit counts only heaps below the water
  (`onBank`), so it would never apply; count length above the ground. It checks **buildings only**:
  "the canal, another crossing" in the spec is new.
- **Stored grades:** `b.grades` holds numbers worked out when built; a live `bridge.grade` change
  needs the choice stored (or re-fitted), not the number.
- **Under heaps** (`rampOf`, `pathRamps.ts:81-96`) level the earth under the deck at water level;
  harmless on level land, still needed on embankments.
- **Falling land** steeper than the ramp is never met; keep a length limit.
- **Rising land:** `rampAlong` only descends, so "the lane climbs on to it" needs the masonry (or a
  rising heap) to target the end's height. Cuttings do: the walls reach the top edges.

### Over time

`Pound.raiseRamps` (`src/core/pound.ts:114`, each frame from `lineJob.ts:96`) raises them over the
whole of `t0` to `t0 + wallRise`, sinking the ramp by `tallest * (1 - share)` so it comes up out of
the land. For the third beat, take the share over the last third of `bridge.buildTime`. Rising heaps
only go up, so the per-frame `settle` of touched points still works. Undo and redo rebuild.

## Placement

- Masonry reaches 4.5 either side of the crown against 5.4 today, so `bridgeAt`'s clash probe
  (`pathBridges.ts:58-71`) rejects no more than now. It doesn't see ramps: `approaches` only stops a
  ramp at another deck, and close humps overlap into a saddle (the higher heap wins), which is fine.
- **Buildings:** today level land has no ramps, so the house check passes trivially. Now it needs
  about 4.5 from a house wall beside the masonry's ends (`fitRamps`, `HOUSE_GAP`). A failure never
  rejects a bridge: the least steep of 6 sites wins, and `keepOut.fixed` (`keepOut.ts:107`) clips
  heaps at buildings, the lock, dock and supply and outflow canals, leaving a step where it does.
- **Lock and dock:** the path crosses the route 10 to 30 from the lock and 14 to 32 from the dock
  (village-path), well clear. A player's own crossing nearer would be clipped.
- **Another stretch of canal** 5 to 8 away: the ramp runs into its works and is cut, breaking the
  lane. Nothing checks this today.
- **Trees and flowers:** each ramp's footprint is up to 7 wide at the masonry.
- **Total footprint:** 16 against 10.8. `rerouteOverBridge` keeps only a straight lead of 2 past the
  masonry (`LEAD`) and rejoins 3 clear of it, so the ramp's last part may run on a bend. It follows
  the path's line, so that is fine.
- Count bridges, splices, `banks` and steep ramps on seeds 1 to 12 before and after.

## Cuttings, ends and bends

- `bridgeSpan` (`src/core/bridgeSpan.ts:14-34`) makes `halfSpan` the larger of 5.4 and the cutting's
  reach plus 0.4; keep the rule with 4.5 from the crown. At depth 1.5 the reach is 6.45 on the
  towpath side and 5.0 offside: ends about 6.25 and 6.0 from the crown, lane flattened from 2.5 to 1.5.
- **Lifted bridge:** `lift = max(0, ground - canal.maxCutting - level)` (`bedAt`,
  `earthworks.ts:51`). On a sloping bed take the largest over the samples under the bridge
  (`bridgeSpan.ts:23-28` already loops over them): headroom is then 1.4 at the uphill face, more
  downhill. Water stays at `level` and still reaches the site while lift is under about 0.95 (the boat
  under 0.4), so abutments and pinch faces go down to the lowest bed. Ramps run from the lane's end.
  Not expected on the tested seeds (the route fills to the dock and is crossed on the valley floor),
  so AC-4 needs its made land, as it says.
- **Crown:** today raised to the higher end (`inkTextures.ts:257-264`, `masonry.ts:137`); keep that.
- **End of a line:** `bridgeSites` offers the last sample (`src/core/pathCrossings.ts:208`). The pinch
  must round the end cap and the towpath's faded end (`STRIP`, `earthworks.ts:40`), then follow the
  next line.
- **Bends:** the arch is a straight barrel; a radius-5 canal leaves it by about 0.26 over 3.2. Let the
  towpath narrow to 0.94, or bend the masonry.
- **The quay link:** near the dock the towpath rises to the quay (`src/core/quayLink.ts`), cutting
  headroom under a bridge there. Add it to the lift, or keep bridges off it.

## Conflicts

- **"One even slope with the hump ... 1 in 2"** contradicts AC-1 and AC-4 (verdict 2).
- **The canal isn't checked** when steepening, and `keepOut` clipping or the canal's cut can leave a
  step AC-2 forbids.
- **The code assumes a bridge centred on the canal.** `at` + `halfSpan` is symmetric: `deckEnds`,
  `onDeck`, `onDeckLine` (`src/core/footpath.ts:115-150`), `rect` (`footprint.ts:107`), `approaches`,
  `inLane`, the paper. The crown is 0.6 to the towpath side and **the ends must be symmetric about
  the crown** (-3.9 to +5.1 for the masonry), so `PathBridge` needs a centre apart from `at`.
- **Water width.** `canal.width` 2.5 is the bed; the water is 5.5 across (`edgeOf`,
  `earthworks.ts:45`; `src/view/waterMesh.ts:258-280`). A 3 channel needs upright walls, and swings
  the towpath from 3.05-4.65 (`towpath.ts:23`) to 1.5-2.7 without its verge.
- **The lane is not worn earth today.** The deck is bare stone (`masonry.ts:156`); the path is painted
  on the terrain only (`world.ts:212-222`).
- **Splayed wing walls and piers** take ground outside the rectangle that `footprint.ts`, `onDeck`,
  `bridgeAt` and `slopePreview.ts` use.
- **Tests that assert today's bridge:** `tests/pathOverWorks.test.ts:95-110` (pounds AC-15: ramps at
  `path.maxGrade`, lane meets water level, `BRIDGE.deck`), `tests/masonry.test.ts:66-95`,
  `tests/earthworksView.test.ts:43-60`, `tests/pathBridgesRun.test.ts:51` (`b.level` is `map.H`: keep
  lift apart) and `:65`, `tests/towpath.test.ts:337-355`, `tests/fingerprint.test.ts:70-73`,
  `tests/pathBridgesView.test.ts`.
- **Drawing heights are hard-coded** to a 10.8 span and today's arch (`src/view/inkTextures.ts:234-298`),
  and a level drawing scales heights with its span.
- **Creases** are fixed thirds (`ELEVATION_CREASES`, `inkTextures.ts:271`): 3.0 of a 9 paper. The arch
  with its ring is about 4.7, so the middle panel needs over half, centred on the crown, with wings
  of about 2.1.

## Already there

- Square to the canal, placement, re-routes, scars: `planPathWorks` (`pathBridges.ts:86`).
- Built in order along the line, chisel tap, camera, blocked editing and lock: `BuildQueue`
  (`src/core/buildQueue.ts`), `LineJob`, `main.ts:113`.
- Masonry rises over `canal.wallRise` 0.7 (`src/view/pathBridges.ts:26-33`); ramps rise with it.
- Undo and instant redo: `builtBridges`, `reroutedPath`, `reshapedGround` (`src/core/changes.ts`).
- Ramps with bare-earth sides like an embankment's, their trees cleared, hachures and the paper strip
  in the survey.
- Paper cut-out in three panels, inked on one face, no stake inside:
  `src/view/pathCutouts.ts:169-232`, `src/view/guideState.ts:30-35`.
- Brick texture and material (`src/view/materials.ts:162`, used for chimneys), and stone.
  `holdingWallGeometry` (`masonry.ts:268`) builds a coped wall through posts of varying height, a
  start for parapets and wings.
- The supply and outflow canals are a stone-lined channel about 2.9 wide (`createStoneBanks`,
  `masonry.ts:23`), a start for the pinch's faces, which need a width per sample.

## Seams

- **Activity, changes, CLEARABLE_KINDS:** nothing new. Pinch, lift and ramps derive from the bridges;
  `t0 = -Infinity` already means finished.
- **Build queue:** give `BuildItem` an optional rise; `endTime` the max of `t0 + rise`
  (`buildQueue.ts:84-89`). Bridges under 12.6 apart overlap; a line takes at most 0.2 s longer.
- **Path laying:** `progress(s, time, rise)` (`src/core/pathStretches.ts:103`) and `wornLines` take one
  rise; a stretch needs its own, set from its site.
- **Ground:** the pinch lies inside today's water, so it can be all meshes over an unchanged
  heightmap. The grid is 0.5: a 1.2 shelf is 2.4 cells and an upright wall smears over one, so masonry
  must hide what lies behind, including the easing from the old track to the ledge. The water mesh,
  end cap and exit quad need a half-width per sample (`waterMesh.ts:278`, `340`, `430`). Footprint,
  protected width, `keepOut` and water reach need no change for the pinch. The ramps do change the
  ground, inside `Pound.rebuild` and `raiseRamps` as now.
- **Live config:** `PathBridge` (`footpath.ts:12-35`) keeps `i`, `at`, `dir`, `level`, `t0` and the
  grade choice; derive the rest when used. `Pound.follow` (`pound.ts:154`, gated by `game.ts:261`)
  must watch the `bridge` keys; `PathBridges` rebuilds only on `path.revision`; `drawingKey`
  (`pathCutouts.ts:38`) ignores settings. A change of up to about 2 per end stays on the straight lead.
- **Config:** new `bridge` group, panel rows (`src/ui/panel.ts:169-170`), `look.brickColor`.
  `path.bridgeHalfSpan` and `bridgeWidth` are read by `bridgeSpan`, `bridgeAt`, `bridgeSites`,
  `masonry.ts:105`, `src/studio/earth.ts:83-90`. Clamp `bridge.length` to what the arch needs and
  `bridge.channel` to the water's width.
- **Game:** no temptation to grow.
- **New units:** a pure `core` module for the shape (envelope, arch, lane profile, lift, ends,
  material) used by mesh, ramps, ink, pinch and tests; a `view` module for the mesh (`masonry.ts` is
  near the 400-line limit).

## Look-dev

- Through the studio first: brick and stone; level land, embankment and cutting, each with pinch,
  towpath and ramps; the three beats; the paper drawing with the ramps' strip.
- Worth adding: a 1 in 2 approach, a lifted bridge on a cross slope, passengers under the arch, a
  bridge at the end of a line.
- Reuse: `path-bridge` (`src/studio/subjects.ts:270`), `embankment`, `cutting` (`src/studio/earth.ts:157`,
  `202`), `cutting-survey`, `hachures` (`earth.ts:333`, `420`), `towpath`, `path-reroute`.
- The paper's inked face points back along the canal (`-dir`), so both outer panels turn toward
  `-b.dir`: flip `out` for one side (`pathCutouts.ts:184-196`). From the far side the paper is plain.

## Performance risks

- 2 to 4 bridges a map. Merge each into a few meshes per material. Shadows double the cost under
  SwiftShader. Animate beats by transform, visibility or draw range, not rebuilt geometry.
- Ramps now rise on every bridge, not only over embankments: during the third beat each frame settles
  their ground, bumps `pound.revision` and so redoes whatever watches it, grass included
  (`src/view/grass.ts:345`). Short, but on SwiftShader worth measuring.
- `rampReach` walks each heap (every 0.25) out to the land, in planning and rebuilding: more heaps
  than today on level land. Measure against AC-13, with up to 6 sites per crossing
  (`pathBridges.ts:136`) and failed gradient tries.
- Paper: two 1024-wide canvases per distinct shape, redrawn while aiming over cuttings.

## Build notes

- Owner: keep the building simple, three beats only. The model is a **plain brick canal bridge**: a
  flush arch ring (stone on brick bridges), flat brick faces, straight splayed wing walls, plain
  square end piers, and a thin coped parapet in one smooth low curve, with a brick-edged narrowing
  carrying the towpath under the arch. No pilasters, stone band, domed or round-topped piers or
  curved walls. The 1 in 3 slope and bare earth ramps are confirmed.
- Towpath side: the canal's right, `-(-dir.z, dir.x)`, that is `side = -1` in `deckEnds`.
- Test lane over soffit along the whole arch, and lane against ground at both masonry ends on level
  land: the margins are small.
- A lifted bridge's paper stands at `level + lift` (`pathCutouts.ts:177-216`); `drawingKey` includes
  lift and material.
- Material: a separate `mulberry32(seed * K + C)() < brickShare` disturbs no stream; taken multipliers
  are 131, 977, 1013, 7919 (`src/core/mapgen.ts:121-309`). Pick `K` so seeds 1 to 12 give both.
- Two pinches close along the canal must merge. `bareGround` needs the wings and piers too
  (`tests/bareGround.test.ts:174`).
- The spec's "What this replaces" also covers `specs/systems/village-and-people.md:88-96`.

## Code map

- `src/core/pathBridges.ts` `aeae3197e12d` plans bridges, re-routes and ramps
- `src/core/bridgeSpan.ts` `615465380255` a bridge's length and end heights
- `src/core/footpath.ts` `e40d16c599b0` `PathBridge`, `deckEnds`, `onDeck`
- `src/core/pathRamps.ts` `e45b84945c68` earth ramps and their grades
- `src/core/pathReroute.ts` `8448857540ce` re-routes, gradient check, `LEAD`
- `src/core/pathCrossings.ts` `eff2a1de38ce` crossings and candidate sites
- `src/core/pathStretches.ts` `098e6e7854d8` how stretches are laid over time
- `src/core/footprint.ts` `ade85e104941` the ground a line's works take
- `src/core/changes.ts` `67ae8d93bc53` undoable changes
- `src/core/buildQueue.ts` `da2ac50dfb8e` the masons' queue, `risen`
- `src/core/lineJob.ts` `005dfacff5ff` clearing, digging, building
- `src/core/config.ts` `f9280676b222` settings
- `src/core/earthworks.ts` `2ac5dd156b92` ground shaping, cut ranges, ramps
- `src/core/towpath.ts` `59394c16c652` towpath cross-section
- `src/core/pound.ts` `48ea836cdbff` derived ground, ramp raising, follow
- `src/core/keepOut.ts` `f3cfd8f73162` what heaps may not reach
- `src/core/canalWorks.ts` `5c4a36af4ce1` `inLane`
- `src/core/heightmap.ts` `5a75f41f3991` the 0.5 grid
- `src/core/mapgen.ts` `7e765e52e526` seeded streams, `MapData.seed`
- `src/core/boat.ts` `425e0b866232` boat states
- `src/core/lockRun.ts` `f00d769186d9` the boat's track
- `src/core/slopePreview.ts` `054d725bdd2e` survey hachures with ramps
- `src/view/masonry.ts` `6877862642ce` today's bridge mesh, stone banks, wall geometry
- `src/view/pathBridges.ts` `0079b2f5b75e` bridge view
- `src/view/pathCutouts.ts` `198cb0a00b16` paper bridge and strip
- `src/view/inkTextures.ts` `689785831d39` bridge drawing
- `src/view/guideState.ts` `7227c6639eae` stakes kept out of paper bridges
- `src/view/terrainMesh.ts` `e2e7ed28f7b3` heaped earth's colour
- `src/view/waterMesh.ts` `5fec08681240` water width
- `src/view/world.ts` `6865770fef3e` boat placing, passengers, path paint
- `src/view/structures.ts` `d5557eb4238e` boat model
- `src/view/people.ts` `5b5d4e696e57` figure sizes
- `src/view/materials.ts` `e65409e3abb2` stone and brick materials
- `src/studio/subjects.ts` `828e9b3a44cc` studio subjects
- `src/studio/earth.ts` `6273be9d19ac` earthwork studio scenes
- `tests/pathOverWorks.test.ts` `755300343e31` ramps to bridges
- `tests/pathBridgesRun.test.ts` `6620d4a5a2fb` boat under the arch
- `tests/towpath.test.ts` `6f6281f03b75` towpath AC-9
- `tests/earthworksView.test.ts` `8d38d9a7740d` bridge ends and crown
- `tests/masonry.test.ts` `270d345c0e47` bridge mesh
- `tests/pathBridgesView.test.ts` `a01e38a103fc` bridge view
- `src/core/bridgeShape.ts` `cb5615fb5f3a` the new bridge's shape and pinch
- `src/view/bridgeModel.ts` `efa53cb08758` the new bridge, posed by beat
- `src/view/bridgeParts.ts` `e226a15e7657` its geometry helpers
- `src/view/bridgeInk.ts` `d09bfc1b381c` the new paper bridge
- `src/studio/bridges.ts` `a8fc6942f22e` the bridge studio scenes
- `tests/bridgeShape.test.ts` `263166084f29` the shape
- `src/view/bridgeTextures.ts` `c3b245228dbf` the bridge's own stone textures
