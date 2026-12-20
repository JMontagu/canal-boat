---
id: undo-redo
title: Undo and redo
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code: [src/core/canal.ts, src/core/game.ts, src/ui/keys.ts]
tests: [tests/canal.test.ts, tests/game.test.ts, tests/keys.test.ts]
---

# Undo and redo

## Goal

The player is never stuck: any line can be taken back, without limit, so a failed canal is a
puzzle to adjust, not a punishment.

## Behaviour

- Z undoes a whole approved line at once: the terrain, the path, the spoil piles, the retaining
  walls and the cleared trees and flowers are restored exactly. Shift+Z redoes it.
- History has no step limit and stores changes to the touched cells, not snapshots. A new line
  clears redo. Lock toggles are not part of history.
- Undo during a survey cancels the survey.
- Undo and redo are blocked while water is in the canal, while the crew digs, while trees are
  cleared and while the masons build. The lock nudges to show why.
- The feeder, lock chamber and outflow canal are never undone.

## Acceptance criteria

- [ ] AC-1: Undo restores terrain, path and piles exactly; redo puts the line back. (check:
      `tests/game.test.ts` › "undoes a whole surveyed line at once…", "redo puts the line back")
- [ ] AC-2: There is no step limit, and a new action clears redo. (check: `tests/canal.test.ts` ›
      "History" tests; `tests/game.test.ts` › "steps back through every approved line, with no
      limit", "a new line clears redo")
- [ ] AC-3: Undo cancels a survey in progress. (check: `tests/game.test.ts` › "undo cancels a survey
      in progress")
- [ ] AC-4: Undo and redo are blocked while water is in the canal or work is under way. (check:
      `tests/game.test.ts` › "opens and closes, and blocks digging and undo…", "blocks the lock,
      undo, redo…", "blocks digging, the lock and undo while the masons work")
- [ ] AC-5: The feeder and outflow canals survive undoing everything. (check: `tests/game.test.ts` ›
      "keeps the feeder canal when everything is undone", "carves the dry outflow canal into the ground and keeps it
      through undo")
- [ ] AC-6: After a stalled run the player can undo the bad line and succeed. (check:
      `tests/game.test.ts` › "after a stalled run the player can undo the bad dig and succeed")
- [ ] AC-7: Z and Shift+Z map to undo and redo. (check: `tests/keys.test.ts`)

## Tuning

None.

## Out of scope

- Undoing part of a line.

## Open questions

- Touch gestures (two-finger tap to undo, a redo icon) are planned for the mobile phase in the
  original spec.
