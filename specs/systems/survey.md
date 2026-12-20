---
id: survey
title: Survey
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code:
  [
    src/core/game.ts,
    src/core/steering.ts,
    src/view/surveyGuide.ts,
    src/view/guideState.ts,
    src/view/inkTextures.ts,
  ]
tests: [tests/game.test.ts, tests/steering.test.ts, tests/surveyGuide.test.ts]
---

# Survey

## Goal

The player plans the canal by laying a survey line in ink from the canal end. Surveying is the
only way to dig, and the line shows before anything is dug whether it can be built.

## Behaviour

- The canal end is a ringed snap point. Hovering within the snap radius highlights it and shows
  the buildable line; clicking it starts a survey.
- While surveying, the line follows the cursor, turning no tighter than the minimum radius.
  Targets behind the end, beside it or inside a turning circle are out of reach.
- The line is drawn as survey ink on a parchment wash, with a stake, paper tag and ground mark at
  each station (a flag every 2 units, the last at the target). Ink and paper colours only, no
  signal colours:
  - dark ink: can be dug;
  - cinnabar circles, with a link to the cursor: out of reach;
  - ochre ink, stopping where it is blocked: blocked (off the map, into the village, alongside or
    across the outflow canal).
- **Survey gravity:** a line near the tightest turn is pulled onto it, harder the closer it is.
  Within a few degrees of straight ahead there is no gravity, so straight lines stay straight.
  Gravity never pulls tighter than the limit and is never used on the way to the dock. The
  turning circles show faintly while surveying, and the one near the cursor glows with the pull.
- Near the dock the target snaps onto it; the dock ring grows and the goal column brightens.
  The dock is always marked in gilt ink with a surveyor's staff.
- Clicking again approves the line. A line that cannot be dug is refused and surveying continues.
  Right-click or Esc cancels. Approved lines chain end to end.
- Surveying is only possible from the canal end, never across the lock, and not while water is in
  the canal. Opening the lock while surveying cancels the survey. A wooden tap sounds on starting,
  cancelling and approving.

## Acceptance criteria

- [ ] AC-1: The canal end is only picked up within the snap radius. (check: `tests/game.test.ts` ›
      "only picks up the canal end when the cursor is on it")
- [ ] AC-2: Nothing is dug until the line is approved, and cancelling leaves the canal alone.
      (check: `tests/game.test.ts` › "digs nothing until the line is approved, and cancelling leaves
      the canal alone")
- [ ] AC-3: A flag stands every two units, the last at the target. (check: `tests/game.test.ts` ›
      "plants a flag every two units along the survey line, with the last at the target")
- [ ] AC-4: The line never turns tighter than the minimum radius, and refuses targets behind, beside
      or inside the turning circle. (check: `tests/game.test.ts` › "minimum turn radius" tests;
      `tests/steering.test.ts`)
- [ ] AC-5: Out-of-reach and blocked lines are drawn distinctly and cannot be approved. (check:
      `tests/game.test.ts` › "refuses to approve a line that cannot be dug, and keeps surveying";
      `tests/surveyGuide.test.ts` › "draws the red turning circles…", "draws a blocked line in ochre
      ink…")
- [ ] AC-6: The dig plan shown is exactly what the crew then digs, and planning does not change the
      game. (check: `tests/game.test.ts` › "dig plan" tests)
- [ ] AC-7: Survey gravity behaves as described, including the dead angle and never at the dock.
      (check: `tests/game.test.ts` › "survey gravity" tests; `tests/steering.test.ts` › "gravityFor")
- [ ] AC-8: The target snaps onto the dock within the dock snap radius. (check: `tests/game.test.ts`
      › "snaps the survey target onto the dock when the cursor is near it")
- [ ] AC-9: No survey can start while water is in the canal. (check: `tests/game.test.ts` › "cannot
      survey from the end while water is in the canal")

## Tuning

`survey.markerSize`, `endSnap`, `dockSnap`, `flagSpacing`, `gravity`, `gravityRange`, `deadAngle`,
`showGuides`; `canal.minRadius`.

## Out of scope

- Branching canals; surveying from anywhere but the canal end.

## Decisions

- 2026-12-20: Survey-and-approve is the way to dig. Drag-to-dig, and anything else in the
  original spec that contradicts survey-and-approve, is retired.

## Open questions

- Touch input for surveying (mobile phase).
