---
id: village-path
title: Village path
status: adopted
owner:
updated: 2026-12-22
baseline: 0.0.13-alpha
code:
  [
    src/core/villagePath.ts,
    src/core/mapgen.ts,
    src/core/footpath.ts,
    src/core/pathCrossings.ts,
    src/core/pathReroute.ts,
    src/core/pathBridges.ts,
    src/core/pathPreview.ts,
    src/view/terrainMesh.ts,
    src/view/world.ts,
    src/view/masonry.ts,
    src/view/pathBridges.ts,
    src/view/pathCutouts.ts,
    src/view/surveyGuide.ts,
    src/core/pathStretches.ts,
    src/core/pathRamps.ts,
    src/core/bridgeSpan.ts,
    src/core/canalWorks.ts,
  ]
tests:
  [
    tests/villagePath.test.ts,
    tests/mapgen.test.ts,
    tests/pathCrossings.test.ts,
    tests/pathBridges.test.ts,
    tests/pathBridgesRun.test.ts,
    tests/pathBridgesView.test.ts,
    tests/pathPreview.test.ts,
    tests/surveyGuide.test.ts,
    tests/pathStretches.test.ts,
    tests/pathOverWorks.test.ts,
  ]
---

# Village path

## Goal

An old footpath crosses the map through the village, as it would have in the 1700s: it winds along
the hillsides rather than climbing over them. The canal has to respect it, so wherever the player
digs across the path, the masons build a stone bridge to carry it over. The path makes the map feel
lived in, and gives the player's line a consequence they can see.

## Behaviour

### The path on a new map

- A single path enters from one map edge, passes through the village green, and leaves by a
  different edge: the opposite edge or a side edge, whichever the land suits. It never starts and
  ends on the same edge. It follows the seed: the same seed always gives the same path.
- It is the path on the village green, carried on to the map edges.
- **Laid out like a 1700s path:** it follows the contours. It prefers to keep level along a
  hillside, winds round hills instead of going over them, and only climbs where it has to, never
  steeper than a maximum gradient. It is not straight and has no sharp corners; its bends are
  gentle and irregular, like a path worn by feet and carts. It never crosses itself.
- **In the village** it is a street: between the buildings and round the green it may turn as
  tightly as it needs to. It joins the ring path round the green at one point and leaves it at
  another, at least 30 degrees round from the first.
- **How it is laid out:** from each crossing (below), a search finds the cheapest way to a map edge
  and to the green, made only of short straights and arcs at the minimum radius. Climbing costs
  more, the further the steeper; ground beside the canal's likely line costs more, so the path
  keeps off the valley floor except to cross it; seeded noise makes it meander. A move steeper
  than the maximum gradient, or onto ground that is off limits (the lock, the dock and quay, the
  supply and outflow canals, the buildings), is never made. If no way is found within the
  gradient, more is allowed, a step at a time.
- **Crossing where the canal will go:** near the canal's start (the lock, A) and near its end (the
  dock, B), the path crosses the flat valley floor at right angles to where the canal will likely
  go (the guaranteed route). Each crossing is where the valley, sides and all, is gentlest across,
  10 to 30 units from the route's start and 14 to 32 from its end. The path runs dead straight
  for 3 units either side of the route there. On a new map there is no bridge at either place: the
  path crosses open ground, and gets a bridge when the player's canal is dug through it, like any
  other crossing. The path never crosses the supply or outflow canals, which have no bridges
  ([village-and-people](village-and-people.md)).
- The path keeps clear of the lock, the dock, the quay and the buildings. It runs through woods and
  wildflowers on a cleared strip, so trees never stand on it.
- It is drawn as a worn earth track a little wider than a person, ragged at the edges where the
  grass grows back, slightly sunk into the ground (5 cm), and painted into the terrain like the
  contours, so it follows every rise and fall. Where the canal is dug, the cut shows instead.

### When the canal crosses the path

- Wherever the player's canal crosses the path, the **masons build a stone bridge** after the crew
  has dug that line, in the same way as they build retaining walls: in order along the line, at
  the wall speed, with chisel taps, with the camera following them, and with digging, the lock and
  undo blocked until they finish. A line that crosses the path and also needs walls has both built
  in one pass along the line. The bridge is a humpbacked stone arch, its deck at right angles to
  the canal, high enough for the boat to pass under. Over an embankment earth ramps carry the path up
  to it, and over a cutting it reaches from one top edge to the other (see [pounds](pounds.md)).
- **A short crossing:** where the canal cuts across the path in a stretch no longer than the bridge
  is wide, the bridge stands where the path crossed and the path runs straight over it.
- **A long crossing:** where the canal runs along the path, or meets it at a shallow angle, for a
  stretch longer than the bridge is wide, the bridge is built at the best place in that stretch:
  where the canal is straightest, near the middle of the overlap. The path is then re-routed:
  - it leaves its old line before the canal, comes to the bridge at right angles, crosses, and
    rejoins its old line after the canal;
  - where it must, it runs alongside the canal, at a fixed distance from the edge of its works (its
    cut, or the slope of an embankment or cutting), like a towpath;
  - the new line still follows the path rules above (gradient, gentle bends, clear of buildings)
    and never touches the water;
  - it goes through woods rather than round them: trees on the new stretch, or under the bridge,
    are felled with the line's other trees before digging (nature-and-clearing AC-10).
  - The old stretch of path that the canal swallowed is gone; nothing is drawn in the water.
- **The old line stays as a scar:** where a re-route (over a bridge or along the bank) leaves the
  path's old line, that old stretch is not wiped away. It stays in the landscape as a faint scar
  of worn ground, `path.scarStrength` as strong as the path, sunk and coloured by the same
  amount. Where the canal is dug through it, the cut shows, as for the path. Scars from several
  re-routes all stay.
- **The new line is built, not drawn at once:** like the bridge it leads to, a re-routed stretch
  appears as the masons build it. It is laid from each end where it leaves the old line, and
  extends along its route to meet the bridge, both halves reaching the bridge's deck as the
  bridge finishes rising. It starts when the masons begin their pass along the line and grows
  steadily until the bridge has risen (its start along the line plus `canal.wallRise`), so path
  and bridge finish together. Over the same time the old stretch fades from the path to its scar.
  A re-route along the bank, with no bridge, is laid the same way from both ends to its middle,
  finishing when the masons have passed its place (its build item's start plus the rise time).
- Until the new stretch reaches a place it is not drawn there; the path's plan (where it runs, and
  what it clears) is the whole new line from the start, as now.
- **Any number of crossings:** the canal can cross the path any number of times at different
  places. Each crossing gets its own bridge and its own re-route. Two crossings close together
  never share or overlap a bridge, and a re-route never runs onto another crossing's bridge.
- A crossing is only bridged once. Digging the same place again, or widening the canal there, does
  not build a second bridge.
- **Undo and redo:** undoing a line removes the bridges built for it and puts the path back as it
  was, with no scar where it was re-routed; redo builds them again, with the new stretches and the
  scars shown whole at once, as redone bridges stand at once. The path's state, scars included, is
  part of each undo step.
- **Water and boat:** bridges never stop the water. The boat passes under every bridge without
  touching it.
- **Survey:** while the player aims a survey line, each bridge it would need is shown as a paper
  drawing of the bridge, as a 1780s surveyor would draw it in ink, cut out, folded twice into a
  zig-zag and stood on its edge across the canal where the bridge will stand, at the bridge's own
  size. The creases show as pressed lines, and the folded panels catch the light differently. No
  survey stake stands inside it. Where the line would re-route the path, the new stretch of path is
  shown as an inked paper strip laid along the ground. Trees the bridge or the new stretch would
  fell are drawn as paper trees, like the ones in the canal's way. All of them move as the line is aimed and go when
  the survey is approved or cancelled. They use the survey's ink and paper colours. Crossing the
  path never blocks a survey.

## Acceptance criteria

- [x] AC-1: The path is the same for a seed and differs between seeds. (check:
      `tests/villagePath.test.ts` › "is the same for a seed and differs between seeds")
- [x] AC-2: The path runs from one map edge, through the village green, to a different map edge,
      never starting and ending on the same edge. (check: `tests/villagePath.test.ts` › "seed N:
      runs edge to a different edge through the village green", seeds 1 to 12)
- [x] AC-3: The path follows the contours: no 4-unit stretch is steeper than the maximum gradient
      (within 5 percent, where a stretch straddles two moves), and on average it climbs well under
      it. (check: `tests/villagePath.test.ts` › "seed N: follows the contours…")
- [x] AC-4: The path has no sharp corners: outside the village street, no bend is tighter than
      the minimum radius, and it never crosses itself. (check: `tests/villagePath.test.ts` › "seed
      N: has no sharp corners outside the village street, and no loops")
- [x] AC-5: On a new map, the path crosses the guaranteed route near the lock and near the dock,
      on the flat valley floor, within 8 degrees of a right angle, with no bridge yet. It never
      crosses the supply or outflow canal. (check: `tests/villagePath.test.ts` › "seed N: crosses
      the likely canal line square, near the lock and the dock")
- [x] AC-6: The path keeps clear of the lock, the dock, the quay and every building, and no tree
      or wildflower stands on it. (check: `tests/villagePath.test.ts` › "seed N: keeps clear of
      the lock, the dock, the buildings and every tree")
- [x] AC-7: The path never blocks the guaranteed route: on every tested seed, the route still fills
      to the dock. (check: `tests/mapgen.test.ts` › "seed N: the route fills to the dock and a
      straight dig stalls", with the path on)
- [x] AC-8: A canal line that cuts across the path gets exactly one bridge there, at right angles
      to the canal, built by the masons after the line is dug, with digging, the lock and undo
      blocked until it is built. (check: unit test)
- [x] AC-9: A canal line that runs along the path for longer than the bridge is wide gets one
      bridge; the path is re-routed to cross it at right angles and rejoin its old line, and never
      touches the water. (check: unit test)
- [x] AC-10: A canal that crosses the path several times gets one bridge per crossing, none
      overlapping. (check: unit test)
- [x] AC-11: Undo removes a line's bridges and restores the path; redo brings them back. (check:
      unit test)
- [x] AC-12: Bridges never stop the water, and the boat passes under every bridge without touching
      it. (check: unit test, and the QA playthrough on seed 7)
- [x] AC-13: A survey line shows a paper cut-out of each bridge it would need, and of any
      re-routed stretch of path, which go when the survey is approved or cancelled. (check:
      `tests/surveyGuide.test.ts` › "SurveyGuide: village path cut-outs", and
      `tests/pathPreview.test.ts`: the preview shows the bridges the masons then build)
- [x] AC-14: Where a line re-routes the path, the old stretch stays as a scar `path.scarStrength`
      as worn as the path, and undo removes it. (check: `tests/pathStretches.test.ts` › "AC-14:
      the scar is painted into the ground at its strength", "re-routes in a dug route", and the QA
      playthrough's `path-scar` step)
- [x] AC-15: A re-routed stretch is not drawn before the masons begin the line; it grows from the
      ends where it leaves the old line toward the bridge, is complete when the bridge has risen,
      and the old stretch fades to its scar over the same time. Redone, both show whole at once.
      (check: `tests/pathStretches.test.ts` › "AC-15: …" before, during and after, and redone;
      look reviewed on the studio sheet `path-reroute`)

## Tuning

In `src/core/config.ts`, the `path` group, shown as "Village path" in the tuning panel:

- `path.enabled` (on): turn the path off, for testing other systems. New map.
- `path.width` (1.6): width of the worn track. Applies at once.
- `path.maxGrade` (0.167, 1 in 6): steepest gradient the path will take. New map.
- `path.minRadius` (6): tightest bend outside the village street. New map.
- `path.wander` (0.5): how much the path meanders; 0 is the cheapest line. New map.
- `path.towpathOffset` (1.2): gap from the edge of the canal's works where a re-routed path runs
  alongside the canal.
- `path.bridgeHalfSpan` (5.4): from the canal's centre line to the end of each abutment, at least:
  over a cutting a bridge is longer.
- `path.bridgeWidth` (3.2): a bridge's width along the canal. A crossing no longer than this,
  along the canal, is a short crossing.
- `path.scarStrength` (0.45): how worn the scar of a re-routed path's old line is, as a share of
  the path (0 leaves no trace). Applies at once.
- `look.pathColor`: the worn earth's colour.
- `survey.previewEvery` (0.25 s), in the "Survey" group: while a line is aimed, the bridges and
  re-routes it would need are planned again at most this often, since a plan can take a good part
  of a frame. Until then the last cut-outs stay.
- Bridges are built at the retaining walls' speed and rise time (`canal.wallSpeed`,
  `canal.wallRise`), so they need no speed of their own. A re-routed stretch is laid from the start
  of the masons' pass until its bridge has risen, so it has none either; changing
  `canal.wallRise` live re-times both.

The crossings are laid square; the 8-degree tolerance in AC-5 is a check, not a setting.

The bridge's size is in config (`path.bridgeHalfSpan`, `path.bridgeWidth`) so the core can use
it. It was first taken from the supply and outflow bridges, which are now removed
(village-and-people, 2026-12-23).

## Out of scope

- People walking along the path.
- Path junctions, branches, or more than one path.
- The player drawing, moving or removing the path.
- Fords, stepping stones or wooden bridges: every crossing is a stone bridge.
- Bridges or paths as a cost or a limit on the player.

## Decisions

- 2026-12-20: Requested. The canal may cross the path any number of times; every crossing gets a
  stone bridge at right angles to the canal, and a long overlap re-routes the path over the bridge,
  alongside the canal if need be.
- 2026-12-20: The path does not use the arch bridges on the supply and outflow canals. Near the
  start and end it crosses the flat valley floor at right angles to where the canal will likely go.
  (2026-12-23: those bridges are removed; see village-and-people.)
- 2026-12-20: The path may leave by the opposite edge or a side edge, but never starts and ends on
  the same edge.
- 2026-12-20: Bridges are built like retaining walls.
- 2026-12-20: The survey shows each bridge, and any re-routed path, as an inked paper cut-out laid
  on the ground, as a 1780s surveyor would draw it.
- 2026-12-20: The path on the village green is this path.
- 2026-12-20: Map generation does not check how the guaranteed route crosses the path. Any
  crossing is fine, because it can always be bridged.
- 2026-12-21: The maximum gradient is 1 in 6, not the 1 in 8 first proposed. The map rises about
  5 units toward every edge, and at 1 in 8 the only way out was a long climbing loop. 1 in 6 is a
  usual limit for an old foot or packhorse track.
- 2026-12-21: A re-route no longer steers round standing trees: it cuts through them, and they
  are felled with the line's other trees. The path's plan then does not depend on which trees
  stand, so the survey's preview is what the masons build, and the survey can mark the trees.
- 2026-12-21: In the village the path is a street and may turn tightly between the buildings and
  round the green; the minimum radius applies outside it.

- 2026-12-21: Where a line's canal ends on the path, or its cut just reaches the path, that is a
  crossing: the bridge stands at the end of the line, and the next line carries the canal on under
  it.
- 2026-12-21: Where the canal cuts into the path and the path comes out on the same side, there is
  no bridge: the path is re-routed along the bank, `towpathOffset` from the water.
- 2026-12-21: A re-route rejoins the path's old line within 24 points either side of the crossing,
  beyond the bridge's deck. Like the path on a new map, it takes a little more gradient, a step at a
  time, only if there is no way within the maximum.
- 2026-12-21: Bridges are planned when the crew finishes a line, not while it is dug.
- 2026-12-21: In hard cases, where the canal leaves no room for a line that keeps every rule (such
  as crossings close together at a sharp angle), the path goes straight onto and off the bridge and
  its bends are eased as far as they will go. It may bend more tightly than the minimum radius
  there, or cross a corner of an abutment, but it never runs in the water. Edge cases in hard
  layouts are accepted rather than tuned for.
- 2026-12-21: The survey preview is the masons' own plan run as a dry run on the aimed line, so
  the cut-outs show what will be built. A bridge is drawn as its elevation (parapet, arch ring and
  voussoirs, coursed spandrels, hatched water) on a paper cut-out the bridge's span long, laid
  across the canal where it will stand. A re-routed stretch is a parchment strip with pecked inked
  edges, stopping at the bridge's drawing. Both are in the survey's parchment and iron-gall ink,
  whatever the line's status. Re-planning is limited by `survey.previewEvery`.
- 2026-12-21: Lying flat, the bridge's drawing was hard to see from the usual low camera, so it
  stands up instead: cut to the bridge's outline, solid, creased at the thirds and folded 30
  degrees each way into a zig-zag so it stands on its own, with the arch whole on the middle panel
  square across the canal. It is inked on one face. The survey's stakes inside it are left out.

- 2026-12-22: Requested. A re-routed path's old line stays as a faint scar, and the new stretch
  is built like the bridge: it extends along its route to meet the bridge, timed to the bridge's
  rise so they finish together. It starts when the masons begin the line, not when the bridge
  starts to rise: the rise alone (0.7 s) would make it a dash rather than building.
- 2026-12-27: [pounds](pounds.md) adds how the path meets embankments and cuttings: ramps, longer
  bridges, re-routes clear of the slopes, and holding walls where there is no way round.
- 2026-12-22: The scar's strength is 0.45, not the 0.25 first proposed: at 0.25 it could not be
  seen from the game's default camera.
- 2026-12-27: A plan may take up to 0.5 s ([pounds](pounds.md) AC-18). Most take a few thousandths of
  a second; the times are in the PR that built the ramps.

## Open questions

-
