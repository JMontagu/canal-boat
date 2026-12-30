---
id: bridges
title: Humpback bridges
status: built
owner:
updated: 2026-12-29
code: [src/core/pathBridges.ts, src/core/bridgeSpan.ts, src/view/pathBridges.ts]
tests: [tests/pathBridges.test.ts, tests/pathBridgesRun.test.ts, tests/pathBridgesView.test.ts]
---

# Humpback bridges

## Goal

Where the canal cuts the village path, the masons put up a single-lane humpback bridge, as they did
all over England in the 1790s. The player sees it spring up over a timber frame, and is left with a
landmark their own line put there.

## Behaviour

Where a bridge stands, and how the path is re-routed to it, stays as in
[village-path](village-path.md). This spec covers the bridge itself: its shape, how the canal and
towpath pass under it, and how it is built.

### Its shape

- **One arch, one lane.** A single low arch spans the canal, just wide enough for one cart to
  cross. It stands square to the canal.
- **The hump:** the lane follows the top of the arch, climbing to a rounded crown and down again with
  no level stretch on top. It is steeper than the path is on open land, so it reads as a humpback.
- **The approaches:** the ground rises to meet the bridge. An earth ramp on each side carries the path
  up to the masonry in one even slope with the hump, usually about 1 in 2.7, so that the lane
  ends at the height of the masonry's end walls and runs off them with no ledge. Where there is no room for that
  (a house, the canal, another crossing) the ramp may steepen, to 1 in 2 at most, but only beyond the
  masonry: over the arch the slope never changes. The ramps' sides slope
  like an embankment's and are bare earth, like the canal's banks.
- **The arch** is a ring of wedge-shaped voussoirs with a keystone, springing from a thick abutment
  on each bank. On each face the ring stands proud of the wall, deep enough to read
  as cut wedges, and the keystone stands out furthest.
- **The walls:** spandrel walls rise from the ring on each face. Beyond the abutments they carry on
  as straight wing walls that splay outward, coming down with the lane and holding back the earth of
  its ramps. Each wing ends in a plain, squat pier.
- **The parapet:** a low wall along each side of the lane, following the hump in one smooth curve and
  topped with heavy coping stones. Its courses and coping run with the slope of the deck, not level.
- **The lane** over it is the village path's own worn earth, unbroken from one side to the other.
- **Its size:** on level land the masonry is about 9 long, and about 17 with its ramps. The lane
  stands about 2.7 above the water at the crown.

### What it is built of

- **Brick or stone, by map.** Builders used what was local, so the map's seed picks one for all of
  its bridges: warm orange-red brick throughout, the same in its walls and arch ring, with a few darker ones, with a stone keystone and coping, or coursed stone
  throughout, like the lock and quay. The shape is the same in both.

### The bridge hole

- **The canal is pinched.** Under the bridge the water narrows from both sides to about half its
  usual width, so the arch can be short. The banks ease in before the bridge and out after it in a
  gentle curve, and are faced with masonry where they are narrowest.
- The towpath swings in with its bank. The arch spans water and towpath together, so its crown
  stands a little to the towpath's side of the canal's centre line.
- The water is as level and as deep there as anywhere, and the pinch never stops it.
- **The towpath goes under the arch.** It runs on beside the water without a break, at its usual
  height, narrowing as in any tight place but never below its least width, with headroom to walk.
  It no longer clips through the abutment.
- One boat fits at a time. It passes without touching the masonry.

### On different ground

- **The arch is the same size everywhere.** Only the walls and the earth behind them change with the
  land.
- **Level land and embankments:** the ramps run from the land up to the masonry on both sides, by the
  rule above. On an embankment they are longer, as they climb its height too. This replaces the
  gentler ramps of [pounds](pounds.md).
- **Over a cutting:** the abutments stand in the cutting, and the walls and their filling carry the
  lane out to the top edges. The deeper the cutting, the flatter the hump. The crown is never below
  the land it crosses, unless one end stands higher (below).
- **Land too high to cut:** where the canal's bed and towpath climb with the land, the whole bridge
  is lifted with them, so its hump stands above the path on the hill.
- **Land that falls across the canal:** the ramp on the low side runs on down until it meets the
  land, so it is longer. Where the land at one end is higher than
  the crown, the walls and their filling carry the lane on up to it instead of coming down.

### How it is built

After the crew has dug the line, the masons work along it as now (see
[retaining-walls](retaining-walls.md)). A bridge goes up in about three seconds, in three beats that give
the feel of how it was really done rather than each step of it:

1. **Abutments and frame.** The abutments rise from the banks, and a timber frame (the centering)
   stands up between them, its curved top matching the underside of the arch.
2. **The arch.** The ring closes over the frame from both sides at once, and the keystone drops in
   last.
3. **The hump.** The frame is struck: it drops clear of the arch and comes down timber by timber,
   and the arch stands alone. The walls, wing walls, parapet and piers are built up course by course,
   with the lane and coping laid as the courses reach them. Last, with the rest of the ground work,
   the earth ramps rise to meet them and the banks draw the channel in to the width of the bridge
   hole, the towpath swinging in with its bank.

- The new stretch of path reaches the bridge from both sides as the last beat ends, and the old
  stretch has faded to its scar by then (village-path AC-15).
- Chisel taps play, the camera follows the masons, and digging, the lock and undo are blocked until
  they are done, all as now.
- Undo takes the bridge away and gives the channel its full width back. Redo brings back the
  finished bridge at once, without the beats.

### In the survey

- The paper drawing (village-path) shows the finished bridge at its own size: arch ring, keystone,
  humped parapet, wing walls and piers. The timber frame is not drawn.
- The ramps show beyond it as today: the path's paper strip, with hachures down their sides.
- It is cut to the masonry's outline, as long as the masonry, and stands on its edge across the canal
  with the arch whole on the middle panel, so its creases move to suit the arch. Its two wings both
  fold forward, toward the inked face, like an opened triptych, not one forward and one back in a
  zig-zag as before. The inked face looks back toward the canal's end, where the line is surveyed
  from.
- Its ink lines tell brick from stone: fine courses for brick, larger blocks for stone, in the same
  ink on the same paper.
- The pinch is not drawn: it always comes with a bridge, so the bridge's drawing stands for it.
- Trees and flowers under the bridge, its wing walls and its ramps are marked and cleared as now.

### Look-dev

The bridge is a new look, so the build pauses for it: the owner approves its studio sheets before it
goes into the world (`docs/process/look-dev.md`). They show the finished bridge in brick and in
stone; on level land, on an embankment and in a cutting, each with the towpath under it; the three
beats side by side; and the paper drawing.

A typical map has two to four bridges. From far off, the joints between bricks or stones fade into
one tone, and the hump, arch and coping still read.

### What this replaces

The build updates these specs in the same change:

- [village-path](village-path.md): the bridge's shape, its rising in `canal.wallRise`, its paper
  drawing's zig-zag fold, and
  `path.bridgeHalfSpan` and `path.bridgeWidth`.
- [pounds](pounds.md) AC-15, "Over an embankment" and "Over a cutting": the ramps' slope, and the
  arch no longer stretching from edge to edge.
- [towpath](towpath.md) AC-9 and "At a bridge": the towpath passes under, not through.
- [village-and-people](village-and-people.md): it keeps the masons' bridges as they were.

## Acceptance criteria

- [x] AC-1: Every bridge has one arch of the same span and rise, on level land, embankments and
      cuttings, and stands square to the canal. (check: unit test: `tests/bridgeShape.test.ts` › "bridges AC-1: …", `tests/pathBridges.test.ts`)
- [x] AC-2: The lane climbs without a break to one crown and down again, or on up to an end whose land
      is higher than the crown. With its ramps it meets the path at both ends with no step. It is no
      steeper than `bridge.grade` where there is room, and never steeper than `bridge.maxGrade` but for the known limits. (check: unit test: `tests/bridgeShape.test.ts` › "bridges AC-2: …"; `tests/pathOverWorks.test.ts` › "bridges AC-2: seeds …")
- [x] AC-3: Under a bridge the channel is `bridge.channel` wide, easing in and out with no step. Its
      bed carries on from the canal's on both sides with no step, and its water is level with the
      canal's. (check: unit test: `tests/bridgeShape.test.ts` › "bridges AC-3: …")
- [x] AC-4: The towpath runs unbroken under the arch at its usual height, never narrower than
      `towpath.minWidth`, touching no masonry, with at least `bridge.headroom` above it, also where
      the bed climbs. (check: unit test: `tests/bridgeShape.test.ts` and `tests/pathOverWorks.test.ts` › "bridges AC-4: …")
- [x] AC-5: The boat, with its passengers, passes under every bridge without touching the masonry or
      the towpath; today the passengers clip the arch. (check: unit test: `tests/pathBridgesRun.test.ts` › "bridges AC-5: …")
- [x] AC-6: The three beats follow one another in order. The ring closes evenly from both sides with
      the keystone last; the frame stands until the keystone is in, and none of it is left at the
      end. (check: unit test: `tests/bridgeShape.test.ts` › "bridges AC-6: …")
- [x] AC-7: A bridge takes `bridge.buildTime`, 3 seconds by default, and digging, the lock and
      undo are blocked until it is finished. (check: unit test: `tests/pathOverWorks.test.ts` › "bridges AC-7: …")
- [x] AC-8: The new stretch of path meets the bridge as its last beat ends. (check: unit test: `tests/pathOverWorks.test.ts` › "bridges AC-8: …")
- [x] AC-9: Undo removes the bridge and restores the land and the channel exactly; redo brings back
      the finished bridge at once. (check: unit test: `tests/pathOverWorks.test.ts` › "bridges AC-9: …")
- [x] AC-10: The survey's paper bridge has the size, place, outline and material of the bridge then
      built, with the arch whole on its middle panel and both wings folded toward the inked face.
      Exactly the trees and flowers in its way are marked and then cleared. (check: unit test:
      `tests/surveyGuide.test.ts`, `tests/footprint.test.ts` and `tests/clearingPreview.test.ts` ›
      "bridges AC-10: …")
- [x] AC-11: Changing any `bridge` setting live reshapes the bridges already standing, and undo and
      redo still restore the land exactly. (check: unit test: `tests/pathOverWorks.test.ts` › "bridges AC-11: …")
- [x] AC-12: On every tested seed the guaranteed route still fills to the dock with its bridges
      built, and a straight dig over the hill still stalls. (check: unit test: `tests/towpath.test.ts` › "bridges AC-12: …", `tests/mapgen.test.ts` › "bridges AC-12")
- [x] AC-13: No plan of bridges, ramps, walls and re-routes takes longer than 0.5 s, as in pounds
      AC-18. (check: manual, 2026-12-29: 720 aims on seeds 1 to 12, slowest 36 ms, 57 ms before)
- [x] AC-14: The owner approves the studio sheets before the bridge goes into the world, and QA
      playthrough screenshots show a finished bridge with the towpath under it, and one with its
      frame up. (check: manual, 2026-12-29: studio sheets approved; `qa/playthrough.spec.ts` ›
      "QA close-up of a bridge going up")
- [x] AC-15: All of a map's bridges are of one material, the same each time for a seed, and seeds 1 to
      12 include both. (check: unit test: `tests/bridgeShape.test.ts` › "bridges AC-15: …")
- [x] AC-16: At the default settings, on level land with room, a bridge's masonry is no more than 9.5
      long, the whole with its ramps no more than 17.5, and its lane no more than 2.8 above the water.
      (check: unit test: `tests/bridgeShape.test.ts` and `tests/pathOverWorks.test.ts` › "bridges AC-16: …")

## Known limits

- In a hard layout, such as crossings close together or a bridge squeezed between a house and the
  canal, even a ramp of 1 in 2 may not fit. The bridge still goes in the best place there, and its
  ramp may then be steeper or end in a step. It never blocks a line, and never reaches into the water.
- Where the path is re-routed to such a bridge, it may climb natural land more steeply than its own
  gradient, as far as its re-routing already allows (up to twice). Seen on a made-up canal that
  crosses the path again and again, at up to 1.5 times.

## Tuning

A new `bridge` group in `src/core/config.ts`, shown as "Bridges". Unless noted, a live change
reshapes the bridges already standing; one made while water is in the canal takes effect once it has
drained, as for the earthworks. Starting values, to be settled in the studio:

- `bridge.width` (3.2): the bridge's width along the canal. Replaces `path.bridgeWidth`, and still
  decides what counts as a short crossing, for the next line.
- `bridge.channel` (3): the width of the water in the bridge hole.
- `bridge.towpath` (1.2): the towpath's width under the arch, held at `towpath.minWidth` or more.
- `bridge.headroom` (1.6): the least height of the arch above the towpath.
- `bridge.length` (9): the length of the masonry on level land, end to end.
- `bridge.grade` (0.37, about 1 in 2.7): the slope of the hump and its ramps where there is room.
- `bridge.maxGrade` (0.5, 1 in 2): the steepest a ramp may be in a tight place. Where a re-routed path runs is
  settled when its line is dug, so a live change moves the bridge's ends but not the re-route.
- `bridge.parapet` (1.0): the parapet's height above the lane.
- `bridge.buildTime` (3 s): how long one bridge takes, shared equally by the three beats. Applies
  at once.
- `bridge.brickShare` (0.5): the share of maps whose bridges are brick; 0 is always stone, 1 always
  brick. Applies at once.
- `look.brickColor`: the brick's colour. Applies at once.

`path.bridgeHalfSpan` goes: the arch's span follows from the channel and the towpath.

## Out of scope

- Turnover, split, skew, lift and swing bridges, and the towpath changing sides.
- Bridges carrying anything but the village path, and traffic on them.
- The horse and the towrope, and with them the iron rope guards on the towpath's corner.
- The other steps of the real building: digging pits, laying single courses or voussoirs, curing,
  and filling behind the walls.
- Figures of masons and carpenters at work.
- Wear, repairs, bridge number plates and plants growing on the walls.
- Timber piles under the abutments: they would never be seen.

## Decisions

- 2026-12-29: Requested. Bridges are single-lane humpback bridges of the early Canal Mania. This is
  the bridge redesign that [towpath](towpath.md) left to a later spec, so the towpath now passes
  under the arch.
- 2026-12-29: A bridge takes under a second to build, about as now. The building needn't be fully
  accurate, only what is needed to see it, so the six historical steps first described are cut down.
- 2026-12-29: After playing it, under a second was too fast and easily missed: a bridge now takes
  3 seconds.
- 2026-12-29: The canal is pinched at every bridge.
- 2026-12-29: Brick or stone varies by map.
- 2026-12-29: The masonry is plain: straight splayed wing walls and squat piers, with no pilasters
  beside the arch, stone band below the parapet, domed piers or curved walls.
- 2026-12-29: The building shows in three beats: abutments and timber frame, the arch, the hump.
- 2026-12-29: Requested. The ground rises to meet the bridge on bare earth ramps, so it isn't as
  steep: 1 in 3, or up to 1 in 2 where there is no room. On level land that is about 9 of masonry and
  17 in all, and 2.7 high at the crown (10.8 long and 2.0 high today). This replaces an all-masonry
  bridge 12 long at 1 in 2.
- 2026-12-29 (code audit): The headroom over the towpath is 1.6, so the tallest figures,
  1.55 in their hats, fit under the arch. 1.4 was tried to keep an all-masonry bridge short.
- 2026-12-29 (code audit): Where the bed climbs, the whole bridge is lifted with it, so the arch
  always clears the towpath.
- 2026-12-29: The survey keeps the folded, standing paper bridge, showing the finished bridge without
  its timber frame. Its ink tells brick from stone, and the pinch is not drawn.
- 2026-12-29: Requested. Both wings of the paper bridge fold toward its inked face. This replaces the
  zig-zag of village-path (2026-12-21).
- 2026-12-29: Requested at the studio review. The pinch comes at the end with the other ground
  work, not with the abutments; the walls and top grow course by course; and the frame is struck and
  taken down rather than falling away whole.
- 2026-12-29: Requested at the studio review, to be truer to the period. A brick bridge has a brick
  arch ring, with a stone keystone; the parapets are 1.0, not 0.7; and the canal is dry while the
  bridge is built.
- 2026-12-29: A new system spec, as the bridge's rules were spread over village-path, pounds and
  towpath. Where a bridge stands and how the path reaches it stay in village-path.

## Open questions

-
- 2026-12-29: Requested in play-testing. The slope went from 1 in 3 to about 1 in 2.7, so the lane
  ends at the end walls' height; the arch ring stands proud on each face; and the parapet is coursed
  with the deck.
