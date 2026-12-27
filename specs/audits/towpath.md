# Audit findings: towpath

- Spec: specs/systems/towpath.md
- Date: 2026-12-28
- Commit: 3b776e9a65f8dfd6820810055720787c5941df5f

A full audit of the draft, then updates for its revisions (width 1.6, height 0.3, backward arrival
allowed, spoil removed, village-path bridges built by today's rules with the towpath clipping
through them, no hachures on level land, the quay left open to lines as today, the moored boat
fixed). The points the audit raised are settled in the spec; what follows says how, and what the
build must do about each. All of it comes from reading the code and working the geometry by hand;
nothing was run. Heights are over the water unless stated.

## Geometry used throughout

Defaults (`src/core/config.ts:193-297`). Distances are from the canal's centre line unless stated.

- `canal.width` 2.5 is the **bed** width, not the canal's. The banks meet water level at
  `edgeOf` = width/2 + depth x bankRun = **2.75** (`src/core/earthworks.ts:28`). The water ribbon
  is 2.675 either side, so about 5.35 wide (`src/view/waterMesh.ts:278`).
- Water is at `H` (+0.02 when drawn, `waterMesh.ts:260`) and level land is at `H`, so today there is
  no freeboard anywhere.
- **Towpath:** verge 2.75 to 3.05, track **3.05 to 4.65** (least width: to **3.85**), top at
  `H+0.3`. On level land its outer slope (`embankRun` 2) runs 0.6 more, to **5.25**.
- **The verge is too short for the height.** The bank carried up at `bankRun` 1.5 reaches 0.3 only
  at **3.2**. A verge of 0.3 rising 0.3 is 45 degrees, and **the spec accepts that**. So the track
  stays at 3.05, and the towpath side needs a 45-degree lip in place of the bank line: left to
  `cutAt`, the shelf is clipped from 3.05 to 3.2. The 0.5 grid hardly shows the difference (a step
  blends over up to 0.71).
- Today's arch (`src/view/masonry.ts:105-121,135-153`): opening half-width 1.9, springing 0.3, rise
  1.2 (crown 1.5), deck 2.0, flat for |x| <= 2.6, half span 5.4, so 10.8 long. The abutments stand
  in the water (1.9 against 2.675).
- **Naming trap.** Core's "left" (`digAcross`, `earthworks.ts:47-52`; `Reach.left`) is
  `(-dir.z, dir.x)`, which is physically on the **right** of travel in three.js. A rotated group
  (`rotation.y = atan2(dir.x, dir.z)`) puts local `+x` at `(dir.z, -dir.x)`: physically left, core's
  `right`. The quay is at local `+x`, so the towpath side of heading `h` is `(h.z, -h.x)`, core
  `Reach.right`.

## Verdicts

1. **One-sided shelf at one height above the water: holds.** The section is symmetric today and can
   be made one-sided in the ground field. See Conflicts 1 for what the 0.3 height brings.
2. **The quay's side, fixed by the map: holds.** Well defined (physically left of `dock.dir` on
   every seed). Backward arrival is allowed, and lines may cut into the quay as today
   (Conflicts 2).
3. **Room from the lock: holds, with overlaps.** The lock's stone flags (lateral 2.4 to 3.5, top
   0.11) and balance beam (out to 5.05, about 0.6 high, at 2.2 along) meet the towpath's end just
   short of the stub (`src/view/structures.ts:45-65`). The stub starts at 3.0.
4. **Bends: holds at the defaults.** `minRadius` 5 leaves 0.35 inside the 4.65 outer edge; the
   outer slope passes the bend's centre by 0.25, which is harmless as the field is a union of discs
   (max heap, min cut). The panel allows `minRadius` down to 2.5 (`src/ui/panel.ts:71`).
5. **Protected width today: almost nothing is protected** (2.25 centre to centre). The end can be
   exempted cleanly; the dock exemption is about the last 8 units (Conflicts 4).
6. **Guaranteed route: holds (by geometry, not run).** Houses and the lock have less room today
   than the towpath needs, so some lines now approvable will be blocked, as the spec says.
7. **Bridges by today's rules, with the towpath clipping through: holds.** Over deeper cuttings
   they grow longer, as today's rule makes them (Conflicts 5).
8. **Collisions:** holding walls, grass, path paint and the quay; bridges by accepted clipping.
   Survey stakes are on the centre line and unaffected. pounds AC-19, AC-9 and AC-15 are
   compatible; the spec amends pounds AC-4. Spoil stops being a collision because it is removed
   (Conflicts 7).
9. **Survey follows the works by itself: partly wrong.** Paper trees follow the works' reach once
   it includes the towpath. Hachures need code of their own (start at the towpath's far edge, none
   for the low bank).
10. **Drawing it in the ground: holds.** The terrain shader can do it with no new geometry, given a
    new per-vertex distance attribute.
11. **Undo, redo and order: holds, on condition** that towpath width is a pure function of samples,
    settings and places, the same built a sample at a time or rebuilt.
12. **Standing bridges keep their size: holds.** The arch stays a module constant and a bridge
    keeps the `halfSpan` it was built with.

## Conflicts

None of these is open against the spec. Each records how it was settled, or what the build must do.

### 1. The 0.3 raise, side by side with the rest

- **pounds AC-4** says level land gets no embankment, and its table calls level land "an ordinary
  channel". The towpath is now a low embankment along every line. `tests/pound.test.ts:136-139` and
  `tests/earthworks.test.ts:56-62` assert that level ground is never raised. **Settled:** the spec
  amends AC-4, so the build edits pounds and those tests.
- **Hachures on level land: resolved, none** (AC-8). Today an embankment side gets a hachure when it
  reaches past the crest (`earthworks.ts:362-404`, `sideOf` 68-81), and level land gets none, so
  `tests/surveySlopes.test.ts:106-113,123-137` stays right. The shelf's own 0.3 must not count as
  an embankment there.
- **Offside:** unchanged, at water level on level land. Its bank is wholly under water there
  (bed `H-1` to `H` between 1.25 and 2.75), with a bare strip of about 0.1 to 0.3 above
  (`earthworks.ts:249`, `src/view/terrainMesh.ts:77`).
- **Land between `H` and `H+0.3`:** the shelf is partly heaped. **Above:** it is cut to 0.3 and the
  bank rises from 4.65: reach `4.65 + (L - 0.3) x 1.5` for land at `L`, 6.45 at `maxCutting` 1.5
  (offside 5.0; both 5.0 today). Past the limit the ledge is `bed + 1.3` and climbs with it, with
  the same 6.45 reach.
- **Below `H`:** level top to the far edge of the track, then `4.65 + 2 x (0.3 + drop)`: 8.25 at
  `maxEmbankment` 1.5, against 6.95 offside.
- **Lock end and canal end:** the field is a union of discs, so the raised shelf would wrap round
  both ends in a quarter circle unless the ends are squared off. At the lock the keep disc
  (radius 4) holds the ground where `hypot(along, lateral) < 4`, so the inner edge starts about
  2.6 along and the outer edge (4.65 > 4) can reach back beside the chamber, under the balance beam.
- **Grass and paint:** the shelf now moves the ground, so `bareGround`'s `moved > 0.02` test
  (`src/core/bareGround.ts:35-38`) strips grass from it and most of its outer slope. The shader
  turns ground raised 0.25 or more fully to soil (`terrainMesh.ts:71`). It still needs a mask to
  look different from that soil.

### 2. The dock

- **Arrival direction: resolved as allowed.** The towpath's side follows the line, so a backward
  arrival leaves it on the side away from the quay. For the build: choose where "meets the quay"
  switches to "stops at the dock" (a test on the end's heading, say `h · dock.dir`).
- **The quay does not block lines.** Settled: a line may cut into the quay, as today. The quay
  overlaps the canal by design (its cap starts 2.15 from the dock's axis, the banks reach 2.75), so
  a block would have refused many ordinary arrivals.
- **The end need not be on the dock point.** The dock connects within 2.5 (`src/core/site.ts:74-78`),
  sideways included. With the end 2.5 off toward the quay's side the track is at 5.55 to 7.15 from
  the dock point, past the quay (2.15 to 5.45); 2.5 off the other way, it lies over the channel.
  "Meets the quay with no gap or step" needs a connecting piece for offset ends.
- **The quay.** `createQuay` (`masonry.ts:214-245`) covers lateral 2.15 to 5.45, 3.65 either way
  along `dock.dir`, top **0.46**. The track (3.05 to 4.65) falls wholly within its width.
  **The rise fits:** 0.16 takes about 1 unit at 1 in 6 (2 units at 1 in 12), just upstream of the
  quay's end, 3.65 to 4.65 or 5.65 before the dock, outside the dock's keep disc (radius 4). Inside
  that disc the ground is not heaped, but the quay covers it (its boxes run from -0.2 to 0.46). The
  same disc stops a backward arrival's shelf about 2.6 short of the dock point.
- **People on the track.** The dock crowd stands at 3.25 to 4.4 out, along -2 to +2.3, and the
  three passengers at 3.3 to 4.2, along +-3 (`src/view/people.ts:161-222`). Bollards are at 2.65
  (on the verge), lamps at 5.0. The spec says nothing about them: the build may leave them, and
  should show the owner on the quay junction's studio sheet.
- **Existing bug, confirmed: the boat moors away from the quay.** Traced for `dock.dir` = (0, 1),
  heading +z: the quay group has `rotation.y` = `atan2(0, 1)` = 0, so its local `+x` offset is
  world **+x**. `World.placeBoat` (`src/view/world.ts:346-352`) adds `(-dir.z, dir.x) x 0.85` =
  (**-0.85**, 0). Opposite signs. The gap from the 1.2-wide hull to the quay is about 2.55; with
  the sign flipped it would be 0.85. The only test checks the size of the shift, not its sign
  (`tests/world.test.ts:290-307`). boat-and-completion says it "edges across and moors against the
  quay". The spec now fixes it (AC-19). The fix must take the quay's side from `dock.dir`, not the
  sign of the arriving heading: for a backward arrival a plain flip would move it away again.
- Core knows nothing of the quay's side: it is a default argument in two view functions
  (`masonry.ts:219`, `people.ts:201`).

### 3. Protected width and spacing

Today (`canDig`, `src/core/routePlanner.ts:52-75`):

| Against                | Blocked when a new sample is within                 |
| ---------------------- | --------------------------------------------------- |
| canal already dug      | 2.25 (`width*0.9`); the last 7 samples need less    |
| supply canal           | 2.25                                                |
| outflow, from sample 6 | 2.25                                                |
| lock                   | 2.8 of its centre (the chamber isn't otherwise hit) |
| house                  | radius + 3.15 of its centre                         |
| dock, quay             | nothing                                             |
| village clearing       | nothing, only its houses                            |

Claimed per side: offside 2.75, towpath side 3.85 (with the verge); supply and outflow 2.25 (stone,
`masonry.ts:27-32`). Least distance between centre lines:

- player's canal: **5.5** (offside to offside), **6.6**, **7.7** (towpath to towpath);
- supply or outflow: **5.0** or **6.1**.

**Settled:** neither canal's bank may cut into the other's least towpath, so where a towpath faces
an offside the least distance is **7.05, not 6.6**. Stretch B's offside bank line allows the ground
`(dB - 2.75) / 1.5` above water, on level land or in a cutting; it reaches 0.3 only 3.2 from B, and
A's least towpath runs to 3.85. So the player's canal keeps **5.5, 7.05 or 7.7** by which sides
face, and supply or outflow 5.0 or 6.1 (stone lining, no bank line). The protected width is
therefore not one radius per side: it depends on both.

- A holding wall along an older canal stands at `edge + 0.7` = 3.45 from it
  (`src/core/keepOut.ts:185-201`), which at 7.05 is 3.6 from a newer canal, inside its track.
  Those rims and the kept claim (`dug`, a circle of `edgeOf`) must both become per side.
- At 7.7 the two shelves meet in one flat strip. The spec says canals never share a bank; this is
  two banks meeting, and needs nothing done.
- `survey.md` names only the outflow and village as blocking, so it has drifted already.

### 4. The dock exemption

- **End:** the `back < 7` rule (`routePlanner.ts:68-73`) generalises. The need of up to 7.7 means
  exempting about the last 14 to 17 samples; at radius 5 a line cannot come back round inside that.
- **Dock: settled** as about the last 8 units of line before the dock, from any direction a line
  can arrive in today. Today a new sample is checked against the outflow only from its sample 6, at
  2.25 (`routePlanner.ts:64-67`), which lets a line come in up to about 130 degrees from
  `dock.dir`. Keeping today's 2.25 check for the last 8 units (16 samples) of a line that ends at
  the dock does it.
- A straight arrival along `dock.dir` is within 6.1 of outflow sample 6 for its last 3 units, so
  that rule alone no longer lets the ordinary arrival through.
- **Supply canal:** the pre-dug stub (from 3.0) is 5.2 from the supply canal's last sample and 0.8
  from the chamber. The check must apply to new samples only. The first dug sample is clear.

### 5. Bridges by today's rules, with the towpath running through them

**Settled:** nothing about how a bridge is built changes. Any flaw where the towpath meets a bridge
or its ramps is accepted and **must not be worked round**; only the boat's passage matters. A later
spec redesigns the bridges.

Today's bridge is one extruded profile 3.2 along the canal (`masonry.ts:128-162`): solid from
|x| = 1.9 out to `halfSpan`, from below the water up to the deck line, which is 2.0 to |x| = 2.6 and
falls to the end height at `halfSpan` (5.4). On level ground its top at lateral x is
`2 x (5.4 - x) / 2.8`.

- **Level land: clips as intended.** The track (0.3 high) is inside the stone across its whole
  width: top 1.68 at 3.05 and 0.54 at 4.65. The outer slope (to 5.25) stays under the hump's tail.
  Nothing pokes through the deck. Height unchanged, so the towpath is unbroken (AC-9).
- **Arch opening and boat: unaffected.** The opening is |x| < 1.9; the bank starts at 2.75.
- **Embankment: the same.** Ramps and the earth under the ends never rise above water level
  (`src/core/pathRamps.ts:71-97`), so they are never heaped on the 0.3 shelf, and the shelf never
  buries them. The path comes off the deck at 5.4, outboard of the track.
- **Cutting: longer bridges.** `bridgeSpan` (`src/core/bridgeSpan.ts:24-33`) reaches from one top
  edge of the cutting to the other (pounds AC-15, which holds). Today the cutting never reaches past
  5.0, so at default settings every bridge is 10.8. The towpath side now reaches
  `4.65 + 1.5 x (L - 0.3)` for land at `L`, so bridges grow once `L` passes 0.53, up to 13.7 long
  (6.85 each side, as `halfSpan` is symmetric) at `L` = 1.5 and over land too high to cut. This
  follows by itself if `cuttingReach` includes the towpath. Ends meet the land with no step.
- **Live settings:** a `towpath.width` over about 1.9 or `towpath.height` over about 0.5 makes the
  track show through the hump's tail. Accepted.
- Village path paint is painted into the ground under a bridge (Conflicts 8).

### 6. Houses, the lock, held paths and walls

- Canal to house today: radius + 3.15 to the centre, which puts the wall 3.45 (a corner) to about
  4.65 (square on) from the centre line. A holding wall's earth face is 1.15 from the house
  (`keepOut.ts:8-11`). A 3.85 towpath inside such a wall needs about **5.0** to the house wall.
- The lock and dock are kept discs of radius 4 (`site.ts:17-19,56-59`). A towpath-side approach
  needs about 7.85 from the lock centre, against 2.8 today. The stub and dock arrival are inside
  those discs, so must be exempt.
- **Village path gives way: today's rule keeps it too close.** A path is held (not re-routed) when
  every point is `holdRoom` = 1.8 past the cut (`keepOut.ts:25`, `pathBridges.ts:120`), so as near
  as 4.55; its wall's earth face is then 1.4 inward, at **3.15**, inside the least track. On the
  towpath side holding needs about **5.65** (from 3.85), and nearer paths are pushed aside
  (`nudgeOffBank`). The case in `tests/pathOverWorks.test.ts:214-264` (path 5 to 5.4 out) may
  change from held to pushed.
- A re-routed path's gap becomes 4.65 + `path.towpathOffset` 1.2 = **5.85** (6.45 if measured from
  the outer slope's foot), against 3.95 today.
- Holding walls have no least height (`src/core/retaining.ts:41-65`): the 0.3 shelf reaching a rim
  gets a wall about 0.4 high. Walls stand at fixed offsets from what is kept, not at "the towpath's
  far edge": the towpath narrows to end at them.
- Held paths are decided when a line is approved (`src/core/lineJob.ts:60-65`) and in the path
  plan, not by `canDig`, so the survey never blocks for them, as the spec now says.

### 7. Removing spoil

**Nothing gameplay depends on the piles.** They are positions in a list, drawn as instances. Neither
`canDig`, the water, the lock, the boat nor the heightmap reads them, and `placeSpoil` uses no
random numbers, so maps are unaffected. **Saved settings still load:** `mergeConfig`
(`config.ts:306-320`) walks only the keys of the current config, so a saved `canal.spoilClearance`
is ignored, and it disappears at the next save. No QA or e2e preset sets it.

Everything that uses it:

- **Core.** `src/core/spoil.ts` (delete: `PILE_EVERY`, `SpoilMap`, `placeSpoil`). `canal.ts:5-10`
  `Pile`. `digCrew.ts` (`CrewSite.piles`, `CrewEvents.onPile`, `sincePile`, `side`, lines 76-86,
  `changes()` returning `spoilPiles`). `changes.ts:38-44` `spoilPiles` and `ChangeTarget.piles`.
  `site.ts:30,94` `piles` and its revision. `game.ts:37` `GameEvents.onPile`. `bareGround.ts:63`
  the piles' bare discs (and the comment at 27). `config.ts:7,198` `spoilClearance`.
- **View and UI.** `structures.ts:157-215` `PileField`. `world.ts:21,63,137,148,193,319` its use.
  `panel.ts:70` the slider. `main.ts:429` `piles` in the test hook's state.
- **Studio.** `studio/land.ts:10,73-90` draws piles in `groundScene`. `studio/subjects.ts:136-137`
  mentions spoil heaps. `docs/studio/ground.jpg` and `docs/look-book/studio/ground.jpg` show them.
- **Tests.** `tests/spoil.test.ts` (delete). `digCrew.test.ts`, `game.test.ts` (232-283, 444-453,
  576, 725-735), `changes.test.ts:14-33`, `revised.test.ts:37`, `site.test.ts:24`,
  `bareGround.test.ts` (85, 101-102, 200-207), `liveColours.test.ts:39,72`,
  `fingerprint.test.ts:17,69`.
- **e2e and QA.** `e2e/sandbox.spec.ts:14,46` expects `piles > 0`. `qa/playthrough.spec.ts:318,336,
428,471` names them and checks "spoil piles exist". `qa/judge.ts` gives the specs as context.
- **Docs.** `README.md:13` "heaps the spoil". `CHANGELOG.md` needs an Unreleased line (history
  stays).
- **Not affected:** audio and dust (driven by `onDig`; nothing subscribes to `onPile`), grass views
  (they follow `site.revision` and `bareGround`), `lineJob.ts` (comments only, about heaped earth).

Not obvious:

- `SpoilMap` is also what types `CrewSite.map`, which `canDig` needs: replace it with the route
  context's map type, don't just delete it.
- `RevisedList` (`src/core/revised.ts`) is used only for piles, so it and its test case become
  dead.
- `revised.test.ts` asserts every part's revision rises on a dig, piles among them.
- `digCrew.ts:71` `last` is used only to place spoil, so it goes too or lint fails; `structures.ts`
  loses its only use of `brushedMaterial`, `Pile` and `Site`.
- The fingerprint dump loses its pile count. The height and surface hashes should not change, which
  is a good check on the removal.
- digging AC-5 is retired; `digging.md` behaviour and Tuning mention the setting.

**Best removed as its own first stage.** It is a pure deletion with its own criterion (AC-18),
needs nothing from the towpath, and keeps the towpath's diffs and fingerprint changes readable.

**Specs that mention spoil** (checked against the spec's last decision): `digging.md` (lines 37-38,
AC-5 at 54-56, Tuning at 64), `pounds.md` (front matter `code` line 34, Out of scope line 243),
`undo-redo.md` (33, AC-1), `nature-and-clearing.md` (82, 91, AC-14 at 171, 213), `look-and-feel.md`
(77, 156, AC-9 at 196), and `game-spec-v0.1.md` (kept as written). **The list of five is complete**
among the system specs; `specs/process/` and `_template.md` were not read.

### 8. Smaller points

- `path.towpathOffset` already exists (1.2, the village path's gap beside the canal) and the new
  group is `towpath`. The two are unrelated.
- Village path paint and its scars are painted into the ground under and across bridges
  (`src/core/pathWear.ts`, `terrainMesh.ts:72-77`). The towpath must paint over them.
- AC-2 "level across its width" holds only inside a margin on a 0.5 grid. A 0.8 track is 1.6 cells,
  and 0.3 of height over one cell.
- Over land too high to cut, the ledge follows each sample's own bed and the lowest cut wins, so it
  may slope slightly across on a steep climb.
- `towpath.minWidth` should not stop a line already being dug when changed live: check it in
  `planRoute`, beside `tooLow` (`routePlanner.ts:77-83,149`), not in `canDig`, which the crew also
  calls (`digCrew.ts:70`). The check needs the line's heading, from the last two samples.
- pounds has its own AC-18 (plan time); towpath AC-18 is the spoil. Cite by spec name.

## Already there

- Ground derived from the lines and settings, rebuilt exactly on undo and on a live change
  (`src/core/pound.ts:131-165`). Shape settings reshape canal already dug, and wait for water to
  drain (`src/core/game.ts:262`). Covers most of AC-7 and AC-13.
- The bed climbs smoothly over land too high to cut (`bedAt`, `earthworks.ts:34`): a shelf tied to
  the bed gets AC-3 with no new rule.
- Embankment and cutting slopes, holding walls where a slope meets something kept
  (`src/core/retaining.ts:35-65`), with faces computed per side of the rim.
- Per-side reach: `Reach {left, right}` (`earthworks.ts:101-105`) is already used by `band`
  (`src/core/footprint.ts:39-53`), `CanalWorks.past`, `findCrossings`
  (`src/core/pathCrossings.ts:118-121`) and `outOfWater` (`src/core/pathReroute.ts:369-370`).
  Once reach includes the towpath, clearing, paper trees and re-routes keep off it (AC-6, AC-10).
- Blocked lines in ochre stopping at the block, refused on approval
  (`src/core/surveyor.ts:61-66`).
- The survey's line needs nothing: "the towpath is not drawn".
- Digging time is unchanged if the shelf is part of `addSample` (AC-5).

## Seams

- **Activity:** none new. **Build queue:** none; the crew makes it with the dig. **Changes:** none
  new (`dugSamples` and `reshapedGround` cover the shelf); `spoilPiles` goes.
- **`CLEARABLE_KINDS`:** no new kind. Trees and flowers are covered by the reach.
- **Config:** a `towpath` group and `look.towpathColor`; `GROUP_TITLES` and `PANEL_SCHEMA`
  (`src/ui/panel.ts:50-170`). Add the shape keys to what `Pound.follow` watches: `SHAPE_KEYS` and
  `shaped` are canal-only today (`pound.ts:25,137-141`). `stones` and the colour are uniforms
  only.
- **New module** (say `src/core/towpath.ts`): which side, the cross-section, the width at a sample.
  Used by `earthworks`, `keepOut`, `routePlanner`, `bridgeSpan`, the terrain view.
- **`Game` need not grow.** The risk is `Pound` growing a second job (width rules and the paint
  mask). Keep those outside it.

Where symmetry is written in, each needs the side:

- `earthworks.ts`: `sideOf` (68-81), `reachOf` (`side?.outer ?? edge`, 95, which would miss a
  shelf on level land), `cuttingReach`, `addSample` (233-264), `heldAt` (149-176, uses `edge` and
  `crest` with no side), `canalSlopes` (362-404: cutting foot at `edge`, embankment top at
  `crest`), `rampSlopes`.
- `keepOut.ts`: `dug` claims a circle of `edgeOf` (83-85); `canalRims` (185-201); `holdRoom` (25).
- `canalWorks.ts`: one symmetric `edge` (16, 28, 44).
- `routePlanner.ts`: centre-distance checks only.
- `footprint.ts:177`: falls back to `edgeOf` without a reach.

## Look-dev

- The towpath ground: earth, tone, stones, verge. Studio subject on level land, embankment,
  cutting, bend, beside the village path (AC-14). Add the lock end and the quay junction: both have
  collisions.
- Bridges and their paper drawing get no new look. The clipping is accepted.
- Any change to the quay, people or lock stonework.
- The `embankment` and `cutting` sheets change too (wider top, a ledge). The `ground` sheet loses
  its spoil heaps.
- The paper bridge's heights scale by `span/10.8` (`src/view/inkTextures.ts:241-298`), so the
  longer cutting bridges get a taller drawing than the stone. Part of the accepted bridge flaws.

## Performance risks

- **Drawing:** no new draw calls (one fewer without the piles). One more per-vertex attribute on the
  256 x 256 terrain (65k floats), re-uploaded by dirty rows (`terrainMesh.ts:194-224`). Stones are
  procedural in the fragment shader, only where the mask is above zero. A typical canal is about 110
  to 150 units (220 to 300 samples, cap 900), some 200 square units of towpath, so about 1000
  stones: fine in a shader, not as meshes. SwiftShader pays per fragment, so keep the noise to one
  or two octaves behind a branch.
- **Screen size:** at the default camera (distance 70, fov 45, `src/view/cameraRig.ts:16,28`), a
  900-pixel window gives about 15 pixels a unit: track 24 px, verge 5 px, stones 1 to 4 px, less
  when foreshortened. So stones blend into the tone by default and read at close zoom.
- **Every frame:** nothing new needed. Set uniforms only.
- **On change:** `rebuild` visits each sample's disc (more points with a reach of 5.25 or more) plus
  the whole grid: small.
- **AC-17 (plan time 0.5 s), likely the biggest risk:** `CanalWorks.past` skips the slope geometry
  while `widest === edge` (`canalWorks.ts:44`). With a shelf on every line that shortcut never
  applies, and the re-route's lattice search calls it very often. Keep a fast path (an offside edge
  and a per-side width).
- **Holding walls** recompute on every canal revision, so on every sample dug, and are
  O(rim points x samples) once any slope is held (`pound.ts:68-77`, `earthworks.ts:159-163`). The
  wider works and the low shelf reaching rims make held slopes commoner.
- The wider works move re-routed paths further out, so expect village-path seed tests to move.
- **Protected-width check:** up to 500 steps x about 900 samples per aim, with a normal per sample.
  A grid claim like `KeepOut.owner` avoids it.
- `TODO.md` already records the look costing 10 to 20% of frame rate.

## Build notes

- **Suggested first stage: remove spoil** (Conflicts 7, AC-18), before any towpath work.
- Don't work round flaws at bridges or their ramps; check only that the boat passes.
- Planned later: horse, towrope, redesigned bridges with the towpath under them (and to the quay)
  and grass regrowth on the banks. Keep the towpath's look independent of what grows beside it. Bare earth with stones
  was chosen over gravel, a fence or a hedge.
- Paint and clearing need a mask or signed distance beside `hm.channel`, cleared in
  `EarthField.clear` and filled in `settle`/`addSample`: moved ground alone does not tell the track
  from a slope.
- For crisp paint, store the distance across from the water's edge per vertex (it interpolates
  exactly on straights) and threshold in the shader. Seed the stone noise from the map seed in world
  coordinates, so stones never move.
- **Order independence.** `Pound.dig` is incremental and must match `rebuild`. "Eases in and out"
  and "the older one too" narrow samples already added, which max/min accumulation cannot take
  back. Either make the limit a function of position (houses and discs can be looked ahead on the
  ground) or rebuild at the end of a line; test dig against rebuild and undo.
- A bridge is not a tight place: the towpath keeps its full width through it.
- `LockRun` snapshots `cfg.canal` only; the boat and water need nothing from `towpath`.
- The arch is unchanged, so `tests/pathBridgesRun.test.ts`, `pathBridgesView.test.ts` and
  `masonry.test.ts` need no change. AC-9's tests belong in `tests/towpath.test.ts`.
- `tests/holdingWalls.test.ts:89-112` expects walls only within 1.2 of a canal's edge or a house:
  re-check once the shelf reaches rims.
- A typical map (seed 7) gets two bridges on the route, one near each end.
- A straight dig still stalls, since the bed is unchanged.
- Add the towpath mask to the fingerprint only if a refactor could change it.
- **Front matter** (existing files the build will change). New: `src/core/towpath.ts`,
  `tests/towpath.test.ts`.
  - `code:` `src/core/{config, pound, earthworks, heightmap, keepOut, routePlanner, footprint,
bareGround, bridgeSpan, pathBridges, canalWorks, pathReroute, pathCrossings, site, canal, changes,
digCrew, game, revised, spoil}.ts`, `src/view/{terrainMesh, masonry, world, people,
structures}.ts`, `src/ui/panel.ts`, `src/main.ts`, `src/studio/{subjects, earth, land}.ts`.
  - `tests:` `tests/{pound, earthworks, holdingWalls, surveySlopes, pathOverWorks, pathBridges,
routePlanner, mapgen, world, spoil, digCrew, game, changes, revised, site, bareGround,
liveColours, fingerprint}.test.ts`, `e2e/sandbox.spec.ts`, `qa/playthrough.spec.ts`.
  - These match the spec's front matter. Left out, as bridges are built as today:
    `src/core/{footpath, pathRamps}.ts`, `src/view/{pathBridges, pathCutouts, inkTextures}.ts`,
    `tests/{pathBridgesRun, pathBridgesView, masonry}.test.ts`. `bridgeSpan.ts` and `masonry.ts`
    are listed but may need no edit: cutting bridges lengthen through `cuttingReach`, and no quay
    block needs the quay's numbers in core.
  - `spoil.ts` and `spoil.test.ts` are deleted: once they are gone they leave the lists, and
    pounds' `code:` too.
- System specs the towpath changes and should list: pounds (AC-4, AC-8 to AC-10, AC-19, spoil),
  village-path (re-routes, towpath clipping bridges, longer cutting bridges), survey (blocked
  lines), digging (profile, spoil),
  boat-and-completion and village-and-people (quay), undo-redo, nature-and-clearing and
  look-and-feel (spoil).

## Code map

- `src/core/config.ts` `f70019d1b686` every tunable value, saved-settings merge
- `src/core/pound.ts` `85f772f55fa1` the ground for one water level, rebuild and reshape
- `src/core/earthworks.ts` `f9870b9ba45c` cross-section, reach, slopes, heap and cut field
- `src/core/heightmap.ts` `bf2baf2aab8d` the 0.5 grid and its channel array
- `src/core/canal.ts` `3a81adb16d08` canal samples, history, `Pile`
- `src/core/keepOut.ts` `c7980c32ae77` what slopes keep off, and wall rims
- `src/core/retaining.ts` `31fcf335a308` holding walls
- `src/core/routePlanner.ts` `e2ef00f71d64` route planning and what blocks it
- `src/core/surveyor.ts` `913359ac1abb` the survey line
- `src/core/steering.ts` `633f8a8c39dd` turning and gravity
- `src/core/spoil.ts` `a84eef83bf37` spoil placement
- `src/core/revised.ts` `75673a0ce899` revision counting, the pile list
- `src/core/grass.ts` `36ff9fe548c3` where grass tufts grow
- `src/core/mapgen.ts` `7e765e52e526` map layout, dock, stub, village, route
- `src/core/bridgeSpan.ts` `615465380255` a bridge's length
- `src/core/pathBridges.ts` `320610f72a81` bridge planning and the masons' bridges
- `src/core/pathRamps.ts` `e45b84945c68` earth ramps to bridges
- `src/core/pathReroute.ts` `8448857540ce` re-routes clear of the works
- `src/core/pathCrossings.ts` `eff2a1de38ce` where the line meets the path
- `src/core/pathPreview.ts` `6dfb93652a56` survey's path works
- `src/core/footpath.ts` `e40d16c599b0` the path and bridge records
- `src/core/canalWorks.ts` `46b42580fd86` ground the canal takes
- `src/core/footprint.ts` `ade85e104941` clearing footprint
- `src/core/bareGround.ts` `97efb8241df5` where grass cannot grow
- `src/core/pathWear.ts` `ed459960c93b` path paint per vertex
- `src/core/site.ts` `530e9639b8f0` what is on the map, kept discs
- `src/core/game.ts` `b6d387f121f7` core loop
- `src/core/lineJob.ts` `005dfacff5ff` one line's clearing, dig and build
- `src/core/digCrew.ts` `7eafbedf4fe6` the crew
- `src/core/changes.ts` `05d35aacf7ab` undoable changes
- `src/core/slopePreview.ts` `054d725bdd2e` survey slopes
- `src/core/clearingPreview.ts` `586342e60470` survey's marked trees and flowers
- `src/core/clearing.ts` `049665b7ccb3` nature state
- `src/core/lockRun.ts` `f00d769186d9` water and boat run
- `src/core/water.ts` `8d9e2080f5d1` water level
- `src/view/terrainMesh.ts` `90df0ce57575` terrain and ground shader
- `src/view/waterMesh.ts` `5fec08681240` water ribbon
- `src/view/masonry.ts` `6877862642ce` stone banks, arch bridge, quay
- `src/view/pathBridges.ts` `0079b2f5b75e` bridge view
- `src/view/pathCutouts.ts` `198cb0a00b16` paper bridges
- `src/view/inkTextures.ts` `689785831d39` bridge elevation drawing
- `src/view/hachures.ts` `f74fe624c4f7` hachure strokes
- `src/view/structures.ts` `cbc09e0dfe39` lock, boat, spoil views
- `src/view/world.ts` `e12c17e8e107` mooring shift, stonework, view list
- `src/view/people.ts` `5b5d4e696e57` quay crowd and passengers
- `src/view/grass.ts` `a7909d807719` grass tuft view
- `src/view/dust.ts` `21b5bf57f4b7` digging dust
- `src/view/cameraRig.ts` `c858241c4c7a` default camera
- `src/view/sunlit.ts` `57d4e96e2402` shader patching
- `src/ui/panel.ts` `55613908ea71` tuning panel
- `src/ui/audio.ts` `8466631510b9` synthesized sounds
- `src/main.ts` `d81a9dc395b0` wiring and the test hook
- `src/studio/subjects.ts` `96ca02deb256` studio subjects
- `src/studio/earth.ts` `f9819d29cb9e` earthworks studio scenes
- `src/studio/land.ts` `b7d8b5f1ec8a` ground studio scene
- `src/studio/flatSite.ts` `af0398bbe192` studio site
- `tests/helpers.ts` `51b34eef182c` test game
- `tests/world.test.ts` `b942f09fa1a7` mooring test
- `tests/pound.test.ts` `e6c7493db724` level land, edges, bare canal
- `tests/earthworks.test.ts` `8ff83fcb82ab` cross-section
- `tests/holdingWalls.test.ts` `6b08d3cf9b1f` wall placement
- `tests/surveySlopes.test.ts` `c3e00d3bb1c8` hachures and clearing reach
- `tests/pathOverWorks.test.ts` `755300343e31` bridges and held paths over works
- `tests/pathBridges.test.ts` `602515557ac0` bridge planning
- `tests/pathBridgesRun.test.ts` `6620d4a5a2fb` arch clearance test
- `tests/pathBridgesView.test.ts` `a01e38a103fc` bridge view fixture
- `tests/masonry.test.ts` `270d345c0e47` arch and quay geometry
- `tests/mapgen.test.ts` `60e7433f3767` route playability test
- `tests/routePlanner.test.ts` `4e2fc8a438a1` route blocking tests
- `tests/spoil.test.ts` `2596cfb470f6` spoil placement
- `tests/digCrew.test.ts` `10c7e917ec73` crew and piles
- `tests/game.test.ts` `a2e912f80725` game loop, piles
- `tests/changes.test.ts` `80871ffef4e2` changes, piles
- `tests/revised.test.ts` `cc0b828069c3` revision counts
- `tests/site.test.ts` `4f5ba7a7fa35` site changes
- `tests/bareGround.test.ts` `bba5c2a14020` bare ground
- `tests/liveColours.test.ts` `290af5b27959` live colour settings
- `tests/fingerprint.test.ts` `2c00f9e8070f` state dump
- `e2e/sandbox.spec.ts` `535ece910b79` browser smoke test
- `qa/playthrough.spec.ts` `29ef8585b262` QA playthrough
- `README.md` `e35617216123` what the game does
- `CHANGELOG.md` `11285679e204` release notes
