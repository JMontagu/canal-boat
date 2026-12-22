---
id: village-and-people
title: Village and people
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code:
  [
    src/core/mapgen.ts,
    src/view/village.ts,
    src/view/people.ts,
    src/view/world.ts,
    src/view/masonry.ts,
  ]
tests:
  [
    tests/mapgen.test.ts,
    tests/village.test.ts,
    tests/people.test.ts,
    tests/world.test.ts,
    tests/masonry.test.ts,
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
- **Stonework:** the supply and outflow canals are lined with stone to the map edge, each with an
  arch bridge a boat can pass under. There is a quay at the dock with bollards and lamps.
- **People:** small low-poly figures in period dress (tricorn hats, bonnets and skirts), adults and
  children. Six wait on the quay facing the water as a mixed group, and villagers stand about on the
  green. They sway a little, out of step with each other.
- When the boat docks, the crowd and the arriving passengers throw up their arms, wave and hop,
  then calm down once the boat has gone.

## Acceptance criteria

- [ ] AC-1: The village has the listed buildings around a green with a well, on flat ground at the
      lock level, the same for a seed. (check: `tests/mapgen.test.ts` › "village" tests;
      `tests/village.test.ts`)
- [ ] AC-2: The village never blocks the guaranteed route, and a survey into it is blocked. (check:
      `tests/mapgen.test.ts` › "never gets near the guaranteed route…"; `tests/game.test.ts` ›
      "keeps the canal out of the village…", "still lets the player dig the route to the dock with
      the village there, on every seed")
- [ ] AC-3: Village geometry is valid for many seeds. (check: `tests/village.test.ts` › "builds for
      many seeds with no invalid geometry")
- [ ] AC-4: Stone lining reaches the map edge, with a bridge a boat can pass. (check:
      `tests/masonry.test.ts`)
- [ ] AC-5: The dock crowd stands on the quay, clear of the water and the village, and cheers only
      when the boat docks. (check: `tests/people.test.ts` › "dock crowd" tests;
      `tests/world.test.ts` › "World: village and dock crowd" tests)

## Tuning

None (the village follows `map.seed`).

## Out of scope

- Villagers walking about, or reacting to anything but the boat docking.

## Decisions

- 2026-12-20: The village, the stonework and the people are confirmed, replacing the original
  design.

## Open questions

- Not in the original spec. Should the village ever be a destination, for example a second dock?
