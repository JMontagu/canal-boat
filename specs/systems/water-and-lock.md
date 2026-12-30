---
id: water-and-lock
title: Water and lock
status: draft
owner:
updated: 2026-12-30
baseline: 0.0.13-alpha
code:
  [
    src/core/water.ts,
    src/core/game.ts,
    src/view/waterMesh.ts,
    src/view/structures.ts,
    src/view/masonry.ts,
  ]
tests: [tests/water.test.ts, tests/waterMesh.test.ts, tests/game.test.ts, tests/masonry.test.ts]
---

# Water and lock

## Goal

Opening the weir tests the canal: water runs as far as the lock's level allows and stops at the
first crest, so the player can read why a route works or fails.

## Behaviour

- **Commit then flow.** Water is computed only when the weir opens, never while digging.
- The lock chamber at A is carved into the ground and always full, fed by the always-full feeder
  canal. The lock is built from timber and iron with long balance beams, and its gates open.
- **Reach:** the canal is sampled into cells every 0.5 units. Water runs from the lock through
  every cell until the first cell whose bed is at or above the lock level H (less a small dryness
  threshold). Everything beyond stays dry, even if the canal drops again.
- **Level water:** the water has one height from end to end at every moment: H while filling and
  full, sinking evenly as it drains. Its depth is that height less the bed's (see
  [pounds](pounds.md)).
- **Playback:** a soft fill front advances at the front speed, then holds full. Closing the weir
  drains the canal over the drain time and resets it. Closing works part-way through filling; the
  weir cannot reopen while draining.
- When the canal is joined to the dock and fully wet, the water carries on through the outflow
  canal to the map edge.
- The water is a ribbon mesh along the canal with a round cap at its leading edge, which never
  folds on the tightest turn. There is no dry strip between the gates and the dug canal, and water
  stays inside the stone lining of the supply and outflow canals. Faint ripples of light move over
  it, but never the surface itself (see "Moving water" in [look-and-feel](look-and-feel.md)).
- **Controls:** click the lock or the boat, or press Space, to open and close the weir. It has its
  own sound: a windlass ratchet, a timber groan, a chain rattle and a heavy knock, quicker opening
  than closing. Filling plays a rising rush, and a full canal laps softly.
- While water is in the canal, surveying, digging, undo and redo are blocked, and the lock nudges
  to show why.

## Acceptance criteria

- [ ] AC-1: A level or falling canal fills completely. (check: `tests/water.test.ts` › "fills a
      level canal completely", "fills a canal that only falls")
- [ ] AC-2: Water stops at the first cell at or above the lock level, and everything beyond stays
      dry. (check: `tests/water.test.ts` › "stops at the first cell…", "keeps everything beyond a
      crest dry…")
- [ ] AC-3: Depth is the water's level less the bed's height. (check: `tests/water.test.ts` ›
      "cellDepth" tests)
- [ ] AC-4: The front fills at the front speed, drains over the drain time, and can close
      part-way. (check: `tests/water.test.ts` › "WaterPlayback" tests)
- [ ] AC-5: The water surface faces up, stays at or above the bed and never folds. (check:
      `tests/waterMesh.test.ts`)
- [ ] AC-6: The lock chamber is full and visible with the weir shut. (check:
      `tests/waterMesh.test.ts` › "keeps the lock chamber full and visible with the lock closed")
- [ ] AC-7: No dry gap at the gates, and no water outside the stone lining. (check:
      `tests/waterMesh.test.ts` › "No dry gap at the gates, and no water outside the stone" tests)
- [ ] AC-8: The outflow fills to the map edge only once the dug canal joins the dock. (check:
      `tests/game.test.ts` › "fills the outflow canal to the map edge…", "leaves the outflow dry…")
- [ ] AC-9: Space toggles the weir and does not repeat while held. (check: `tests/keys.test.ts`)
- [ ] AC-10: A straight dig over the hill stalls at the crest. (check: `tests/game.test.ts` › "a
      straight dig over the hill stalls at the crest and the boat stops before it")

## Tuning

`water.frontSpeed` (9.5), `drainTime`, `dryThreshold`; `look.waterColor`, `waterOpacity`,
`waterSky`.

## Out of scope

- Limited water supply, overflow over banks, visible pooling in dips, advanced water shaders
  (original spec §13).

## Decisions

- 2026-12-20: The always-full lock chamber, the feeder (supply) canal and the outflow canal are
  confirmed, replacing the original spec's lock at A.
- 2026-12-27: [pounds](pounds.md) replaces the Level water rule: the water is level because the bed
  is, and its surface is never lowered to follow the land. A straight dig still stalls on the hill
  (AC-10), but only where the land is too high to cut.

## Open questions

-
