---
id: survey
title: Survey
status: built
owner:
updated: 2026-12-23
baseline: 0.0.13-alpha
code:
  [
    src/core/game.ts,
    src/core/steering.ts,
    src/view/surveyGuide.ts,
    src/view/guideState.ts,
    src/view/inkTextures.ts,
    src/core/surveyor.ts,
    src/core/config.ts,
    src/main.ts,
    src/view/cameraRig.ts,
    src/studio/subjects.ts,
  ]
tests: [tests/game.test.ts, tests/steering.test.ts, tests/surveyGuide.test.ts, e2e/, qa/]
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
    across the outflow canal, into the protected width of a canal, or with no room for the
    towpath: see [towpath](towpath.md)).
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

### On a touch screen

There is no cursor on a touch screen, so the player picks up the canal end and then aims with the
finger. One finger plans; two fingers move the camera (see
[camera-and-controls](camera-and-controls.md)). The ink, stakes, reach, gravity and dock snap are
exactly as with a cursor; only the gesture changes. It follows the desktop's click-then-aim, so
both inputs teach the same game.

- **Pick up:** a tap on the canal end picks it up and starts a survey, with the wooden tap. The end
  is picked up within a fingertip-sized radius, wider than the cursor's. While it is held, the
  land shows it plainly: see "Holding the canal end" below.
- **Aim:** while the end is held, any one-finger touch on the land aims the line. A slide aims it
  continuously, the line following the finger; a tap puts the target where it lands.
- **Seeing past the finger:** while sliding, the target is held a little above the fingertip on
  screen, so the finger never covers the last stake or the dock ring. A tap puts the target
  exactly where it lands.
- **Lift:** lifting the finger leaves the line where it was, still surveyed and not approved.
  Nothing is dug.
- **Approve:** a tap on the target stake approves the line, as the second click does: tap to place,
  tap the same stake again to approve. A line that cannot be dug is refused and stays surveyed.
  The stake is picked up within the fingertip radius. An accidental double tap that approves is
  taken back with undo.
- **Put down:** a tap back on the canal end puts it down and cancels the survey, with the low tap.
  The parchment undo scrap cancels it too, as it already does (see [undo-redo](undo-redo.md)).
  There is no right-click or Esc on touch.
- **A second finger:** if a second finger lands while one is aiming, the touch becomes a camera
  gesture and the line goes back to where it was before that touch began. The end stays held.
- **Not holding the end:** a one-finger drag pans the map (see camera-and-controls); a tap
  anywhere but the canal end does nothing in the survey. A tap on the lock or boat toggles the
  weir, as a click does; while the end is held, a tap there aims the line instead.
- Mouse and trackpad play is unchanged.

#### Holding the canal end

- While the end is held on touch, the land the line can reach turns to a parchment wash, bounded by
  the inked turning circles, and a short straight survey line runs ahead of the end until the
  finger first aims. It must be plain at a glance on a phone screen at the game's default zoom.
- The wash fades in when the end is picked up and fades out when the survey ends, without
  flashing or pulsing. It is the reach the line already has: where the line can go shows, and
  where it cannot stays as it was.
- It shows on touch only; a cursor survey looks as it does now.
- It is a new look, so it goes through the look-dev studio first: a studio subject shows the
  canal end held and not held, and the owner approves the usual contact sheet before it is put
  into the game. How it reads on a phone is checked in the QA playthrough's phone-sized
  screenshot (AC-19).

## Acceptance criteria

- [x] AC-1: The canal end is only picked up within the snap radius. (check: `tests/game.test.ts` ›
      "only picks up the canal end when the cursor is on it")
- [x] AC-2: Nothing is dug until the line is approved, and cancelling leaves the canal alone.
      (check: `tests/game.test.ts` › "digs nothing until the line is approved, and cancelling leaves
      the canal alone")
- [x] AC-3: A flag stands every two units, the last at the target. (check: `tests/game.test.ts` ›
      "plants a flag every two units along the survey line, with the last at the target")
- [x] AC-4: The line never turns tighter than the minimum radius, and refuses targets behind, beside
      or inside the turning circle. (check: `tests/game.test.ts` › "minimum turn radius" tests;
      `tests/steering.test.ts`)
- [x] AC-5: Out-of-reach and blocked lines are drawn distinctly and cannot be approved. (check:
      `tests/game.test.ts` › "refuses to approve a line that cannot be dug, and keeps surveying";
      `tests/surveyGuide.test.ts` › "draws the red turning circles…", "draws a blocked line in ochre
      ink…")
- [x] AC-6: The dig plan shown is exactly what the crew then digs, and planning does not change the
      game. (check: `tests/game.test.ts` › "dig plan" tests)
- [x] AC-7: Survey gravity behaves as described, including the dead angle and never at the dock.
      (check: `tests/game.test.ts` › "survey gravity" tests; `tests/steering.test.ts` › "gravityFor")
- [x] AC-8: The target snaps onto the dock within the dock snap radius. (check: `tests/game.test.ts`
      › "snaps the survey target onto the dock when the cursor is near it")
- [x] AC-9: No survey can start while water is in the canal. (check: `tests/game.test.ts` › "cannot
      survey from the end while water is in the canal")
- [x] AC-10: On touch, a tap on the canal end, within `survey.touchSnap`, picks it up and starts a
      survey; a tap elsewhere starts nothing. (check: `tests/touchInput.test.ts` › "survey AC-10:
      …"; `e2e/sandbox.spec.ts` › "survey AC-10, AC-14: tap the canal end…")
- [x] AC-11: While the end is held, a one-finger slide anywhere on the land aims the line, which
      follows the finger with the same reach, gravity and dock snap as the cursor; a tap away from
      the target stake puts the target at the tap. (check: `tests/touchInput.test.ts` › "survey
      AC-11, AC-12: a slide aims the line…", "survey AC-11: a slide toward the dock snaps onto it",
      "survey AC-11, AC-12: a tap away from the stake…")
- [x] AC-12: While sliding, the target is held `survey.touchLift` above the fingertip on screen; a
      tap places it exactly at the tap. (check: `tests/touchInput.test.ts` › "survey AC-11, AC-12:
      …", "survey AC-12: the lift is read at each touch")
- [x] AC-13: Lifting the finger leaves the line surveyed and not approved, and nothing is dug.
      (check: `tests/touchInput.test.ts` › "survey AC-13: lifting the finger leaves the line
      surveyed…")
- [x] AC-14: A tap on the target stake, within `survey.touchSnap`, approves the line; a line that
      cannot be dug is refused and stays surveyed. (check: `tests/touchInput.test.ts` › "survey
      AC-14: …"; `e2e/sandbox.spec.ts` › "survey AC-10, AC-14: …")
- [x] AC-15: A tap on the canal end while it is held cancels the survey and leaves the canal alone.
      (check: `tests/touchInput.test.ts` › "survey AC-15: a tap on the canal end while held
      cancels…")
- [x] AC-16: A second finger landing during an aim turns it into a camera gesture, puts the line
      back where it was before that touch, and keeps the end held. (check:
      `tests/touchInput.test.ts` › "survey AC-16: …" (both))
- [x] AC-17: While the end is held, the pick-up look shows; it goes when the survey ends by
      approving, cancelling or undo. (check: `tests/touchInput.test.ts` › "survey AC-17: …" (the
      pick-up look); `tests/reachWash.test.ts`; `tests/surveyGuide.test.ts` › "survey AC-17: …";
      studio `reach-wash` contact sheet, approved by the owner 2026-12-23)
- [x] AC-18: Mouse and trackpad surveying is unchanged. (check: the existing survey unit tests,
      `e2e/sandbox.spec.ts` and the QA playthrough's mouse run pass unchanged)
- [x] AC-19: On a phone-sized screen with touch, the QA playthrough picks up the canal end, aims by
      sliding and by tapping, and approves a line, using touches only; its screenshot while the end
      is held shows the parchment wash. (check: `qa/playthrough.spec.ts` › "QA touch playthrough of
      seed 7 on a phone"; its `phone-held` screenshot, `docs/changelog/touch-survey-held.jpg`)
- [x] AC-20: On touch, a tap on the lock or boat toggles the weir while the canal end is not held,
      and aims the line while it is. (check: `tests/touchInput.test.ts` › "survey AC-20: a tap on
      the lock works the weir…")

## Tuning

`survey.markerSize`, `endSnap`, `dockSnap`, `flagSpacing`, `gravity`, `gravityRange`, `deadAngle`,
`showGuides`; `canal.minRadius`.

Touch: `survey.touchSnap` (the fingertip pick-up radius, in screen pixels, about 32),
`survey.touchLift` (how far above the fingertip the target is held, in screen pixels, about 60),
`survey.tapTime` and `survey.tapMove` (the longest and furthest a touch can be and still count as
a tap). All are read at each touch, so changing one live takes effect on the next touch. None
changes the world: they decide only where a touch lands. `survey.reachWash` (the wash's opacity)
and `survey.reachFade` (its fade time, in seconds): read each frame, so a live change shows at
once. The wash's shape comes from the reach and `canal.minRadius`, so it follows them live.

## Out of scope

- Branching canals; surveying from anywhere but the canal end.
- Redesigning the weir for touch: a tap toggles it as a click does, and nothing more.
- A phone-sized player camera in the look-dev studio.
- Making the whole game fit a phone: performance, layout, the tuning panel and the opening hint on
  touch.

## Decisions

- 2026-12-20: Survey-and-approve is the way to dig. Drag-to-dig, and anything else in the
  original spec that contradicts survey-and-approve, is retired.
- 2026-12-23: Touch planning covers surveying and the touch camera (camera-and-controls AC-7 to
  AC-10), since a phone player cannot plan without moving the view.
- 2026-12-23: A tap on the lock or boat, which already toggles the weir on touch, keeps working
  while the canal end is not held; it is checked, not redesigned.
- 2026-12-23: The reach wash is approved on the usual studio contact sheet and checked on a phone
  in the QA playthrough's phone-sized screenshot; the studio gets no phone camera.
- 2026-12-23: On touch the target is held a little above the fingertip, so the finger never
  hides the end of the line.
- 2026-12-23: Touch planning is tap-to-hold: tap the canal end to pick it up, then any one-finger
  slide or tap aims the line. The owner found on an iPhone that press-and-drag from the end was
  not discoverable. It mirrors the desktop's click-then-aim.
- 2026-12-23: On touch, a tap on the target stake approves the line (tap to place, tap again to
  approve).
- 2026-12-23: On touch, a tap back on the canal end puts it down and cancels the survey; the undo
  scrap cancels it too.
- 2026-12-23: The finger offset applies to slides only; a tap places the target where it lands.
- 2026-12-23: Holding the canal end must show plainly on a phone; a darker ring alone is not
  enough. It shows as the reachable land washed in parchment, bounded by the inked turning
  circles, with a short straight line ahead of the end. Touch only, through the studio first.
- 2026-12-27: [pounds](pounds.md) (AC-9) adds hachures: ink strokes down the slopes of the
  embankments and cuttings the line would need, in the line's own ink.

## Open questions

-
