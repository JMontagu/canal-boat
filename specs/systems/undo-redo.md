---
id: undo-redo
title: Undo and redo
status: built
owner:
updated: 2026-12-28
baseline: 0.0.13-alpha
code:
  [
    src/core/canal.ts,
    src/core/game.ts,
    src/core/config.ts,
    src/ui/keys.ts,
    src/ui/audio.ts,
    src/ui/panel.ts,
    src/view/inkTextures.ts,
    src/studio/subjects.ts,
    src/main.ts,
    index.html,
  ]
tests: [tests/canal.test.ts, tests/game.test.ts, tests/keys.test.ts, e2e/]
---

# Undo and redo

## Goal

The player is never stuck: any line can be taken back, without limit, so a failed canal is a
puzzle to adjust, not a punishment.

## Behaviour

- Z undoes a whole approved line at once: the terrain, the path, the retaining
  walls and the cleared trees and flowers are restored exactly. Shift+Z redoes it.
- History has no step limit and stores changes to the touched cells, not snapshots. A new line
  clears redo. Lock toggles are not part of history.
- Undo during a survey only cancels the survey: the dug canal is left alone. One press is one
  step back; a second press then takes back the last line.
- While the weir is open, undo closes it and takes back no line ([survey](survey.md) AC-28); redo
  is blocked. Undo and redo are blocked while the canal drains, while the crew digs, while trees are
  cleared and while the masons build. The lock nudges to show why.
- The feeder, lock chamber and outflow canal are never undone.

### Undo button

- A small scrap of parchment sits in the bottom-left corner of the screen, with an ink-drawn arrow
  curling back on itself, in the same ink and paper as the survey marks. It carries no words.
- It shows quietly only while there is something to undo: an approved line to take back, a survey in progress to cancel, or an open weir to close. With
  nothing to undo it is not there, except while the canal drains, when it stays dimmed. It fades in slowly when
  there comes to be something to undo, and fades away when there is not. It never flashes, bobs
  or calls attention to itself.
- While undo is blocked (the canal draining, the crew digging, trees being cleared, the masons
  building) the button stays but its ink and paper fade to a faint ghost of themselves, and come
  back to full once undo is possible again. Clicking it while dimmed does what Z does then:
  nothing is undone, and the lock nudges to show why.
- Clicking it is exactly the same as pressing Z: it cancels a survey in progress, else closes an open
  weir, else takes back the last line. The click sounds the low wooden tap that cancelling a survey makes (a blocked
  click too, under the lock's nudge).

- Hovering it darkens the ink and warms the paper a little, as if the scrap were lifted toward
  the light, and shows a pointer cursor. Clicking it never reaches the world under it: it does
  not start, approve or cancel a survey, and does not toggle the weir.
- A line the crew is still working (digging, clearing, building) counts as something to undo, so
  the button shows, dimmed, from the moment the first line is approved.
- It keeps to the screen edge, so it never stops the canal end, the lock or the dock being
  clicked.

## Acceptance criteria

- [x] AC-1: Undo restores terrain and path exactly; redo puts the line back. (check:
      `tests/game.test.ts` › "undoes a whole surveyed line at once…", "redo puts the line back")
- [x] AC-2: There is no step limit, and a new action clears redo. (check: `tests/canal.test.ts` ›
      "History" tests; `tests/game.test.ts` › "steps back through every approved line, with no
      limit", "a new line clears redo")
- [x] AC-3: Undo during a survey cancels the survey and leaves the dug canal as it was; a second
      undo takes back the last line. (check: `tests/game.test.ts` › "undo-redo AC-3: undo cancels
      a survey in progress and keeps the dug canal")
- [x] AC-4: Undo and redo are blocked while the canal drains or work is under way, and redo while water
      is in the canal. (check:
      `tests/game.test.ts` › "opens and closes, and blocks digging and redo…", "blocks the lock,
      undo, redo…", "blocks digging, the lock and undo while the masons work")
- [x] AC-5: The feeder and outflow canals survive undoing everything. (check: `tests/game.test.ts` ›
      "keeps the feeder canal when everything is undone", "carves the dry outflow canal into the ground and keeps it
      through undo")
- [x] AC-6: After a stalled run the player can undo the bad line and succeed. (check:
      `tests/game.test.ts` › "after a stalled run the player can undo the bad dig and succeed")
- [x] AC-7: Z and Shift+Z map to undo and redo. (check: `tests/keys.test.ts`)
- [x] AC-8: The undo button is shown exactly when there is something to undo (an approved line, a
      survey in progress or an open weir) and while the canal drains, and hidden otherwise, including
      after undoing everything.
      (check: `tests/undoButton.test.ts` › "undo-redo AC-8: shown with a line to undo or a survey
      to cancel, hidden otherwise", "survey AC-29: full while the weir is open with no line dug…")
- [x] AC-9: While undo is blocked (draining, digging, clearing, building) the button is dimmed,
      including while the first line is still being worked, and it returns to full once undo is
      possible. (check: `tests/undoButton.test.ts` › "undo-redo AC-9: dimmed while the first line
      is worked, full once it is done", "survey AC-29: full while the weir is open, dimmed while it drains…")
- [x] AC-10: The button fades between hidden, dimmed and full over `ui.undoFade` seconds rather
      than changing at once. (check: `tests/undoButton.test.ts` › "Undo button: the fade", three
      "undo-redo AC-10" tests)
- [x] AC-11: Clicking the button does what Z does: undoes the last line, cancels a survey, closes an
      open weir, or,
      while blocked, undoes nothing and nudges the lock. The click does not reach the world.
      (check: `e2e/sandbox.spec.ts` › "undo-redo AC-11: the undo button does what Z does, and
      never reaches the world"; QA playthrough step `undo` clicks it)
- [x] AC-12: The button is drawn as ink on parchment with no words, sits in the bottom-left corner, and reads as part of the
      survey's paper look, shown full and dimmed. (check: studio contact sheet
      `docs/studio/undo-button.jpg`, approved by the owner; QA playthrough screenshots `05-wait-dig`
      (dimmed) and `06-undo` (full), `docs/changelog/undo-button.jpg`, for the owner's review)

## Tuning

`ui.undoFade` (fade time, in seconds, about 0.6) and `ui.undoDim` (opacity while blocked, about
0.3): both read each frame, so changing either live changes the button at once or on its next
fade.

## Look-dev

The button is a new look, so it goes through the look-dev studio first: a studio subject shows it
full and dimmed, at the game's screen sizes, over the game's daylight, and the owner approves the
contact sheet before it is wired into the game.

## Out of scope

- Undoing part of a line.
- A redo button (Shift+Z stays the only redo).
- A menu, or any other on-screen button.

## Decisions

- 2026-12-23: An undo button is allowed over the world, against the original spec's "no toolbar,
  nothing sits over the world". It is one quiet, wordless paper scrap that shows only when it can
  be used, so the world stays the interface.
- 2026-12-23: The button sits in the bottom-left corner.
- 2026-12-23: While undo is blocked the button stays, dimmed, rather than hiding; clicking it then
  nudges the lock, as Z does.
- 2026-12-23: The button shows during a survey, and clicking it cancels the survey, as Z does.
- 2026-12-23: The button goes through the look-dev studio before it is put into the game.
- 2026-12-23: Undo during a survey only cancels the survey (it used to take back the last line
  too). One press is one step back, for Z and the button alike.
- 2026-12-31: The opening hint is gone and the button also closes an open weir
  ([survey](survey.md)).

- 2026-12-23: The button's click makes the low cancel tap; Z stays silent.
- 2026-12-23: On hover the paper warms as well as the ink darkening (chosen from three looks in
  the studio), since darker ink alone hardly shows on the near-black iron-gall ink.

## Open questions

- Touch gestures (two-finger tap to undo, a redo icon) are planned for the mobile phase in the
  original spec.
