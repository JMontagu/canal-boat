---
id: village-path
title: Village path
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code: [] # proposed: src/core/villagePath.ts, src/core/mapgen.ts, src/core/game.ts, src/view/villagePath.ts, src/view/masonry.ts
tests: [] # proposed: tests/villagePath.test.ts, tests/game.test.ts, tests/masonry.test.ts
---

# Village path

## Goal

An old footpath crosses the map through the village, as it would have in the 1700s: it winds along
the hillsides rather than climbing over them. The canal has to respect it, so wherever the player
digs across the path, the masons build a stone bridge to carry it over. The path makes the map feel
lived in, and gives the player's line a consequence they can see.

## Behaviour

### The path on a new map

- A single path enters from one map edge, passes through the village green, and leaves by another
  edge (normally the opposite one). It follows the seed: the same seed always gives the same path.
- **Laid out like a 1700s path:** it follows the contours. It prefers to keep level along a
  hillside, winds round hills instead of going over them, and only climbs where it has to, never
  steeper than a maximum gradient. It is not straight and has no sharp corners; its bends are
  gentle and irregular, like a path worn by feet and carts.
- **Crossing the canal's start and end:** the path crosses the canal at its start (by the lock, A)
  and at its end (by the dock, B), at right angles to the canal at each crossing, by a stone bridge
  that is already there on a new map.
- The path keeps clear of the lock, the dock, the quay and the buildings. It runs through woods and
  wildflowers on a cleared strip, so trees never stand on it.
- It is drawn as a worn earth track a little wider than a person, slightly sunk into the grass, and
  sits on the terrain like the canal and the contours do.

### When the canal crosses the path

- Wherever the player's canal crosses the path, the **masons build a stone bridge** after the crew
  has dug that line, in the same way as they build retaining walls. The bridge is a humpbacked arch
  like the ones on the supply and outflow canals, its deck at right angles to the canal, high enough
  for the boat to pass under.
- **A short crossing:** where the canal cuts across the path in a stretch no longer than the bridge
  is wide, the bridge stands where the path crossed and the path runs straight over it.
- **A long crossing:** where the canal runs along the path, or meets it at a shallow angle, for a
  stretch longer than the bridge is wide, the bridge is built at the best place in that stretch:
  where the canal is straightest, near the middle of the overlap. The path is then re-routed:
  - it leaves its old line before the canal, comes to the bridge at right angles, crosses, and
    rejoins its old line after the canal;
  - where it must, it runs alongside the canal on the bank, at a fixed distance from the water,
    like a towpath;
  - the new line still follows the path rules above (gradient, gentle bends, clear of buildings)
    and never touches the water.
  - The old stretch of path that the canal swallowed is gone; nothing is drawn in the water.
- **Any number of crossings:** the canal can cross the path any number of times at different
  places. Each crossing gets its own bridge and its own re-route. Two crossings close together
  never share or overlap a bridge, and a re-route never runs onto another crossing's bridge.
- A crossing is only bridged once. Digging the same place again, or widening the canal there, does
  not build a second bridge.
- **Undo and redo:** undoing a line removes the bridges built for it and puts the path back as it
  was; redo builds them again. The path's state is part of each undo step.
- **Water and boat:** bridges never stop the water. The boat passes under every bridge without
  touching it.
- **Survey:** while the player aims a survey line, each place it would cross the path is marked
  with a small bridge sign in survey ink, so the player can see where bridges will go before they
  approve. Crossing the path never blocks a survey.

## Acceptance criteria

- [ ] AC-1: The path is the same for a seed and differs between seeds. (check: unit test)
- [ ] AC-2: The path runs from one map edge, through the village green, to another map edge.
      (check: unit test on many seeds)
- [ ] AC-3: The path follows the contours: no stretch is steeper than the maximum gradient, and it
      climbs less overall than a straight line between the same points. (check: unit test on many
      seeds)
- [ ] AC-4: The path has no sharp corners: no bend is tighter than the minimum radius. (check: unit
      test)
- [ ] AC-5: On a new map, the path crosses the canal by the lock and by the dock, within a
      tolerance of a right angle, each on a bridge. (check: unit test on many seeds)
- [ ] AC-6: The path keeps clear of the lock, the dock, the quay and every building, and no tree
      stands on it. (check: unit test on many seeds)
- [ ] AC-7: The path never blocks the guaranteed route: on every tested seed, the route still fills
      to the dock. (check: the existing full-run seeds in `tests/mapgen.test.ts`)
- [ ] AC-8: A canal line that cuts across the path gets exactly one bridge there, at right angles
      to the canal, built by the masons after the line is dug. (check: unit test)
- [ ] AC-9: A canal line that runs along the path for longer than the bridge is wide gets one
      bridge; the path is re-routed to cross it at right angles and rejoin its old line, and never
      touches the water. (check: unit test)
- [ ] AC-10: A canal that crosses the path several times gets one bridge per crossing, none
      overlapping. (check: unit test)
- [ ] AC-11: Undo removes a line's bridges and restores the path; redo brings them back. (check:
      unit test)
- [ ] AC-12: Bridges never stop the water, and the boat passes under every bridge without touching
      it. (check: unit test, and the QA playthrough on seed 7)
- [ ] AC-13: A survey line shows where it would cross the path. (check: unit test on the survey
      guide state)

## Tuning

Proposed values, to go in `src/core/config.ts` under a new `path` group:

- `path.width`: width of the worn track (about 1.6 units).
- `path.maxGrade`: steepest gradient the path will take (about 1 in 8).
- `path.minRadius`: tightest bend (about 6 units).
- `path.wander`: how much the path meanders on level ground (0 is the smoothest contour line).
- `path.towpathOffset`: distance from the water's edge when it runs alongside the canal.
- `path.bridgeAngle`: how far from a right angle a crossing may be.
- `path.enabled`: turn the path off, for testing other systems.

The bridge's size stays as it is for the supply and outflow bridges (`BRIDGE` in
`src/view/masonry.ts`), moved into config so the core can use its width.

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

## Open questions

- **Start and end crossings:** does "cross perpendicular to the canal start and end" mean the path
  crosses the existing supply canal by the lock and the outflow canal by the dock, on their
  existing arch bridges (this spec assumes so)? Or should it cross the pre-dug stub beyond the lock
  and the dock's mouth, where the player's canal begins and ends?
- **Which edges:** should the path always leave by the opposite edge, or may it leave by a side
  edge when the terrain suits?
- **Bridge build time:** do the masons take time to build a bridge, like retaining walls, and does
  the water wait for them?
- **Survey preview:** is the bridge sign on the survey line wanted, or should crossings only show
  once the bridge is built?
- **Map generation:** must the guaranteed route be checked to cross the path cleanly (for example,
  not run along it for a long stretch), or is any crossing fine because it can always be bridged?
- **Village path:** the village already has a path on its green. Is this the same path, carried on
  to the map edges?
