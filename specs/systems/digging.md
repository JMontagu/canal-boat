---
id: digging
title: Digging
status: draft
owner:
updated: 2026-12-27
baseline: 0.0.13-alpha
code:
  [
    src/core/canal.ts,
    src/core/game.ts,
    src/view/dust.ts,
    src/view/people.ts,
    src/view/terrainMesh.ts,
  ]
tests: [tests/canal.test.ts, tests/digCrew.test.ts, tests/pound.test.ts, tests/game.test.ts]
---

# Digging

## Goal

The crew digs each approved line into the land, so the player watches their plan become a canal,
and the canal's slope follows the land they chose to cross.

## Behaviour

- The canal is one unbranching path of samples from the lock, starting with the pre-dug stub.
- On approval (after any clearing) the crew digs from the canal end along exactly the surveyed
  line, at the dig speed, however long the frame. Flags are taken up ahead of the crew so none
  drops into the canal, then the game returns to idle (or goes on to the masons; see
  [retaining-walls](retaining-walls.md)).
- **Profile:** a fixed-width channel with a flat bed across half the width and sloped banks up to
  the ground. The bed sits a fixed depth below the water's level, and the land is banked up or cut
  through to suit (see [pounds](pounds.md)). The ground is worked out from the lines dug and the
  settings, so it is the same in whatever order it is dug.
- **Spoil piles** are decorative bumps at a fixed clearance beside the canal, kept off the feeder
  canal and the houses. They do not affect water or digging.
- Dust puffs and a soft dig sound play as the crew works; the contour ink fades in; the camera
  follows the crew.
- While the crew digs, the lock, undo, redo and a new survey are blocked (the lock nudges).

## Acceptance criteria

- [ ] AC-1: The bed lies a fixed depth below the water's level, flat across half the width with
      banks sloping to the ground. (check: `tests/pound.test.ts` › "pounds AC-2";
      `tests/earthworks.test.ts` › "the shape of a pound" tests)
- [ ] AC-2: The crew digs exactly the surveyed line, from the canal end, then returns to idle.
      (check: `tests/game.test.ts` › "digs exactly the surveyed line and then returns to idle")
- [ ] AC-3: Digging never goes faster than the dig speed, and faster when it is raised. (check:
      `tests/game.test.ts` › "does not dig faster than the digging speed…", "digs faster when…")
- [ ] AC-4: Flags are taken up well before the crew reaches them. (check: `tests/game.test.ts` ›
      "takes each flag up well before the crew reaches it…")
- [ ] AC-5: Spoil piles sit at the clearance beside the canal, and keep off the feeder canal and
      houses. (check: `tests/game.test.ts` › "leaves decorative spoil piles…", "keeps spoil piles
      away from the feeder canal", "keeps spoil piles out of the houses")
- [ ] AC-6: The lock, undo, redo and a new survey are blocked while the crew digs. (check:
      `tests/game.test.ts` › "blocks the lock, undo, redo and a new survey while the crew digs")
- [ ] AC-7: Several lines chain end to end. (check: `tests/game.test.ts` › "can chain several survey
      lines end to end")

## Tuning

`canal.width` (2.5), `depth` (1), `bankRun` (1.5), `spoilClearance`, `digSpeed`.

## Out of scope

- Variable depth, tunnels, carrying and filling with spoil (original spec
  §13).

## Decisions

- 2026-12-20: The crew digs approved survey lines (see [survey](survey.md)). The original spec's
  drag-to-dig, and its "soil peels away under the cursor" feel, are retired. The tactile pillar now
  lives in the crew's work: dust, dig sounds and the canal forming along the line.
- 2026-12-27: [pounds](pounds.md) replaces the Profile rule and AC-1 (a bed at a constant depth below
  the ground, and digging that never raises it), and brings embankments and cuttings into scope.

## Open questions

-
