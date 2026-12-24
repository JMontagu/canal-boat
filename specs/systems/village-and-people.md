---
id: village-and-people
title: Village and people
status: built
owner:
updated: 2026-12-23
baseline: 0.0.13-alpha
code:
  [
    src/core/mapgen.ts,
    src/view/village.ts,
    src/view/people.ts,
    src/view/world.ts,
    src/view/masonry.ts,
    src/core/config.ts,
  ]
tests:
  [
    tests/mapgenVillage.test.ts,
    tests/game.test.ts,
    tests/village.test.ts,
    tests/people.test.ts,
    tests/world.test.ts,
    tests/masonry.test.ts,
    qa/playthrough.spec.ts,
  ]
---

# Village and people

## Goal

A timber-framed 1700s English village and a crowd at the dock give the canal a purpose: it is
being built for people, who welcome the boat.

## Behaviour

- **Village:** an inn, a stone church, three cottages and four houses around a green with a well
  and a path, on dead-flat ground at the lock level. Front doors face the green and buildings never
  overlap. Houses have pitched roofs, some thatched and some tiled, brick chimneys, doors and
  windows. The inn has two storeys and a hanging sign; the cottages have one low storey. The church
  tower is taller than the nave. The village follows the seed.
- The path on the green carries on to the map edges as the [village path](village-path.md)
  (adopted, not built yet).
- The village stays clear of the lock, the dock, both supply canals, the straight line from A to B,
  the hill and the guaranteed route. A survey into it is blocked at the first house.
- **Stonework:** the supply and outflow canals are lined with stone to the map edge, open to the
  sky: no bridge stands over either of them on a new map, or at any time. Nothing crosses them, so
  nothing needs one. Where a bridge used to stand, the lining runs on unbroken. There is a quay at the dock with bollards and lamps.
- The only bridges in the game are the ones the masons build where the player's canal crosses the
  [village path](village-path.md).
- **People:** small low-poly figures in period dress (tricorn hats, bonnets and skirts), adults and
  children. Six wait on the quay facing the water as a mixed group, and villagers stand about on the
  green. They sway a little, out of step with each other.
- When the boat docks, the crowd and the arriving passengers throw up their arms, wave and hop,
  then calm down once the boat has gone.

## Acceptance criteria

- [x] AC-1: The village has the listed buildings around a green with a well, on flat ground at the
      lock level, the same for a seed. (check: `tests/mapgenVillage.test.ts` › "village" tests;
      `tests/village.test.ts`)
- [x] AC-2: The village never blocks the guaranteed route, and a survey into it is blocked. (check:
      `tests/mapgenVillage.test.ts` › "never gets near the guaranteed route to the dock, so it
      cannot block the canal"; `tests/game.test.ts` › "keeps the canal out of the village…", "still
      lets the player dig the route to the dock with the village there, on every seed")
- [x] AC-3: Village geometry is valid for many seeds. (check: `tests/village.test.ts` › "builds for
      many seeds with no invalid geometry")
- [x] AC-4: Stone lining reaches the map edge. (check: `tests/masonry.test.ts` › "stone lining
      runs the whole way (village-and-people AC-4)")
- [x] AC-5: The dock crowd stands on the quay, clear of the water and the village, and cheers only
      when the boat docks. (check: `tests/people.test.ts` › "dock crowd" tests;
      `tests/world.test.ts` › "World: village and dock crowd" tests)
- [x] AC-6: On a new map, no bridge stands over the supply canal or the outflow canal, on every
      tested seed; the only bridges are the ones built where a dug line crosses the village path.
      The stone lining has no gap where a bridge stood. (check: `tests/masonry.test.ts` ›
      "village-and-people AC-6: on a new map no bridge stands over the supply or outflow canal, and
      the lining is unbroken, seeds 1 to 12", "village-and-people AC-6: the only bridges are the
      masons’ where a dug line crosses the village path", "runs unbroken…"; QA playthrough's
      opening screenshot, `01-hover-end`)
- [x] AC-7: With the supply and outflow bridges gone, the water still fills the supply and outflow
      canals inside their stone lining, and the boat still leaves the map along the outflow.
      (check: existing `tests/waterMesh.test.ts` and `tests/boat.test.ts` still pass; QA
      playthrough's final screenshot, `19-final`)

## Tuning

None (the village follows `map.seed`). `path.bridgeHalfSpan` and `path.bridgeWidth` now size only
the masons' bridges over the path (village-path); they no longer touch the supply and outflow
canals, and their descriptions in the tuning panel say so.

## Out of scope

- Villagers walking about, or reacting to anything but the boat docking.
- Changing the masons' path bridges: they keep the same humpbacked arch the supply and outflow
  bridges had.

## Decisions

- 2026-12-20: The village, the stonework and the people are confirmed, replacing the original
  design.
- 2026-12-23: Requested. The arch bridges over the supply and outflow canals are removed. Nothing
  crosses those canals (the village path keeps off them), so a bridge there carried nothing and
  read as a landmark without a purpose. Bridges now mean one thing: the masons carried the path
  over the player's canal.
- 2026-12-23: Where each bridge stood, the stone lining runs on unbroken, the same as the rest of
  the canal; nothing replaces it.

## Open questions

- Not in the original spec. Should the village ever be a destination, for example a second dock?
