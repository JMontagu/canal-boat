---
id: survey
title: Survey
status: adopted
owner:
updated: 2026-12-31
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
    src/ui/touchInput.ts,
    src/ui/undoButton.ts,
    src/ui/panel.ts,
    src/view/world.ts,
    src/view/reachWash.ts,
    index.html,
  ]
tests:
  [
    tests/game.test.ts,
    tests/steering.test.ts,
    tests/surveyGuide.test.ts,
    tests/touchInput.test.ts,
    tests/undoButton.test.ts,
    tests/reachWash.test.ts,
    e2e/,
    qa/,
  ]
---

# Survey

## Goal

The player plans the canal by laying a survey line in ink from the canal end. Surveying is the
only way to dig, and the line shows before anything is dug whether it can be built.

## Behaviour

- The canal end is marked by a brass compass: see "The compass and the seal" below. Hovering within
  the snap radius highlights it and shows the buildable line; clicking it starts a survey.
- While surveying, the line follows the cursor until it is placed, turning no tighter than the
  minimum radius. Targets behind the end, beside it or inside a turning circle are out of reach.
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
- Clicking the land places the plan, and a red wax seal appears at its far end. Clicking the seal
  approves the line. A line that cannot be dug gets no seal and surveying continues. Clicking the
  compass, right-click or Esc cancels. Approved lines chain end to end.
- Surveying is only possible from the canal end, never across the lock, and not while water is in
  the canal. Opening the lock while surveying cancels the survey. A wooden tap sounds on starting,
  cancelling and approving.

### The compass and the seal

Every action in the survey is a thing standing or lying in the world. The parchment undo scrap (see
[undo-redo](undo-redo.md)) stays the only control drawn on the screen itself. The keys stay as
shortcuts, and nothing needs them.

- **The compass** turns the survey on and off. It is a burnished brass compass set
  flush in the top of a squat, round stone drum, a surveyor's pillar, which stands in the canal
  end. A cream chalk halo round the drum's rim stands out against both grass and mud. It takes the
  place of the ringed snap point: the canal end is picked up by pressing the compass.
  - The drum stands upright on the trench bed at the canal end and rises to just above the banks, its
    top level, so the banks never cut into the compass. "The banks" means the higher of the two tops
    of the cut beside it, so in a deep cutting it is a tall pillar. The survey strip starts from
    under it. A line so short that its seal would touch the drum gets no seal.
  - At the first canal end it stands clear of the lock gates, open or closed. When the weir opens it
    fades out quickly; the water may lap round it for a moment as it goes.
  - The drum and the seal are solid things: a tree or a house in front hides them, and the player
    turns the camera to see them. When a line ends just past the village path, its bridge can cover
    the drum completely. This is rare and accepted: the press still works where the compass would be.
  - It shows exactly when it can be used: when a survey can start, and all through a survey. While
    the crew clears, digs or builds, or water is in the canal, it fades out. It fades in again at
    the new canal end once a survey can start. Once the canal has joined the dock there is no end
    to survey from, so it is gone until that line is undone.
  - It never pulses, bobs or flashes. The survey line and wash show that the survey is on.
  - **Held down:** the brass sinks a little into the drum, like a heavy button. The stone does
    not move. Nothing else happens yet, and there is no sound. It stays down for as long as
    it is held.
  - **Released on it:** the disc rises back, and the survey turns on or off with the wooden tap. A
    long hold counts the same as a quick press.
  - **Abandoned:** the disc rises back with no sound, and the survey is left as it was. A press is
    abandoned when the pointer or finger slides off the compass, when a second finger lands, on Esc
    or right-click, when the system interrupts the touch, or when the compass can no longer be used.
    Sliding back on does not take the press up again.
  - A finger that slides off carries on as an ordinary slide: it pans the map if the survey is off,
    and aims the line if it is on. A mouse that slides off does nothing more until its button is
    released. Esc or right-click during a press abandons the press only; the survey stays on.
- **The seal** builds the plan. It is a glossy dollop of crimson wax, blank until pressed, lying on
  the ground at the far end of the placed line. While it shows, it takes the place of the last stake
  and the target's ring.
  - It appears once a plan is placed: on a click, or on lifting the finger. It is not there while
    the line is still being aimed, or before the first aim.
  - Only a line that can be dug gets a seal. A blocked or out-of-reach line shows its ochre or
    cinnabar ink and has nothing to press.
  - Placing the plan again moves the seal to the new end. Cancelling the survey takes it away.
  - It is pressed by the same rules as the compass. **Held down**, the wax squashes gently and
    nothing is dug. **Released on it**, after any length of hold, it approves the line at once.
    **Abandoned**, it swells back to a blank dollop, with no sound, and the plan stays placed; a
    finger that slid off goes on to aim the line.
  - Once approved, the wax takes an embossed stamp: a crossed spade and pick, the navvies' tools,
    with no words. It shows for long enough to be read, then the seal fades away as the
    crew sets to work, whether they start by clearing trees or by digging. This is only a look: it
    never delays the crew, and undo does not wait for it.
  - A seal is used once. Undoing the line does not bring it back: the compass returns to the earlier
    canal end, and the next plan gets a fresh seal.
  - A plan placed on the dock gets its seal there. This is apart from the seal the dock is given
    when the crew's digging reaches it (see [boat-and-completion](boat-and-completion.md)), which
    is unchanged. On a very short last line the two may show together for a moment.
- **With a mouse:** the line follows the cursor until a click places it, then stays. A second click in
  the same spot builds, even where the dock or survey gravity has pulled the seal away from the
  cursor: a click that would place the plan where it already is counts as pressing the seal. A
  click elsewhere on the land places the plan there instead. A click on a line that cannot be dug
  is refused with today's sound, and the line goes on following the cursor.
  If a plan is already placed, a refused click leaves it as it was.
- "The same spot" means the plan's end would move by less than half the seal's width. The wax
  squashes as if pressed, wherever the dock has pulled it to.
- Both keep one size in the world, like the lock and boat. **The press area** is measured from the
  middle of the compass or seal as drawn. It is a fingertip on touch,
  however far out the camera is. With a mouse it is the snap radius to start a survey, and only the
  disc and halo, or the wax itself, while a survey is on, so short lines can still be placed; a line
  that ends on the compass cannot. If the two areas overlap, the nearer one is taken.
- **Sliding off** means the pointer leaves the press area, or, for a click in the same spot, moves
  more than half the seal's width from where it went down. Until then a slide is still a press.
  Only the pointer moving counts, not the camera moving under it. Losing the pointer or the
  window's focus abandons a press too, so none can stick.
- When a finger slides off, the map or line takes up from where the finger is then, without a jump.
- Where the compass or seal is in front of the lock or boat, or level with it under the cursor, the
  compass or seal is pressed.
- **The undo scrap takes back every action,** one press for one step, and Z does the same:
  - during a survey, it cancels the survey, as now;
  - while the weir is open, whether the canal is filling or full, it closes the weir. The canal
    drains and the boat goes back to the lock, as when the lock is pressed, with the scrap's own low
    tap as well. No line is taken back;
  - otherwise, it takes back the last line, as now.
  - So the scrap shows at full strength whenever the weir is open, even with no line dug. While the
    canal drains (again, even with no line dug), or the crew clears, digs or builds, it is dimmed
    and a press only nudges the lock.
  - Opening the weir is still not part of the history: redo stays blocked while water is in the
    canal, never reopens the weir, and is not cleared by opening or closing it.
  - This changes [undo-redo](undo-redo.md) (its AC-4, AC-8, AC-9 and AC-11) and
    [water-and-lock](water-and-lock.md), which block undo while water is in the canal. The build
    brings both up to date.
- **No opening hint:** the text that explained the controls on first load is removed. The compass is
  the only prompt, and the undo scrap always sits in its corner. The build brings the specs that
  describe the hint up to date: [camera-and-controls](camera-and-controls.md),
  [undo-redo](undo-redo.md) and [look-and-feel](look-and-feel.md).
- **Count and distance:** at most one of each on any map, so neither simplifies at a distance.
- **New looks:** both go through the look-dev studio, and the owner approves their sheet, before
  they go into the world (`docs/process/look-dev.md`). It shows the drum standing in a cut,
  against grass and mud, with the compass up and pressed, and the seal blank, pressed and fading. How they read zoomed right out is checked in the game.

### On a touch screen

There is no cursor on a touch screen, so the player picks up the canal end and then aims with the
finger. One finger plans; two fingers move the camera (see
[camera-and-controls](camera-and-controls.md)). The ink, stakes, reach, gravity and dock snap are
exactly as with a cursor; only the gesture changes. It follows the desktop's click-then-aim, so
both inputs teach the same game.

- **Pick up:** a tap on the compass picks up the canal end and starts a survey, with the wooden tap.
  The compass is pressed within a fingertip-sized radius on the screen. While it is held, the
  land shows it plainly: see "Holding the canal end" below.
- **Aim:** while the end is held, any one-finger touch on the land aims the line. A slide aims it
  continuously, the line following the finger; a tap puts the target where it lands.
- **Seeing past the finger:** while sliding, the target is held a little above the fingertip on
  screen, so the finger never covers the last stake or the dock ring. A tap puts the target
  exactly where it lands.
- **Lift:** lifting the finger leaves the line where it was, still surveyed and not approved.
  Nothing is dug.
- **Approve:** a tap on the wax seal approves the line, as a click on it does: tap to place, tap the
  seal to build. A line that cannot be dug has no seal and stays surveyed. The seal is picked up
  within the fingertip radius. A slide that leaves the seal aims the line instead. An accidental
  double tap that approves is taken back with undo.
- **Put down:** a tap back on the compass puts the end down and cancels the survey, with the low tap.
  The parchment undo scrap cancels it too, as it already does (see [undo-redo](undo-redo.md)).
  There is no right-click or Esc on touch.
- **A second finger:** if a second finger lands while one is aiming, the touch becomes a camera
  gesture and the line goes back to where it was before that touch began. The end stays held.
- **Not holding the end:** a one-finger drag pans the map (see camera-and-controls); a tap
  anywhere but the compass does nothing in the survey. A tap on the lock or boat toggles the
  weir, as a click does; while the end is held, a tap there aims the line instead.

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

- [ ] AC-1: With a mouse, the canal end is only picked up within the snap radius of the compass. (check: `tests/game.test.ts` ›
      "only picks up the canal end when the cursor is on it")
- [x] AC-2: Nothing is dug until the line is approved, and cancelling leaves the canal alone.
      (check: `tests/game.test.ts` › "digs nothing until the line is approved, and cancelling leaves
      the canal alone")
- [ ] AC-3: A flag stands every two units, the last at the target, where the seal takes its place
      while it shows. (check: `tests/game.test.ts` ›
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
- [ ] AC-10: On touch, a tap on the compass, within `survey.touchSnap`, picks it up and starts a
      survey; a tap elsewhere starts nothing. (check: `tests/touchInput.test.ts` › "survey AC-10:
      …"; `e2e/sandbox.spec.ts` › "survey AC-10, AC-14: tap the canal end…")
- [ ] AC-11: While the end is held, a one-finger slide anywhere on the land aims the line, which
      follows the finger with the same reach, gravity and dock snap as the cursor; a tap away from
      the seal and the compass puts the target at the tap. (check: `tests/touchInput.test.ts` › "survey
      AC-11, AC-12: a slide aims the line…", "survey AC-11: a slide toward the dock snaps onto it",
      "survey AC-11, AC-12: a tap away from the stake…")
- [x] AC-12: While sliding, the target is held `survey.touchLift` above the fingertip on screen; a
      tap places it exactly at the tap. (check: `tests/touchInput.test.ts` › "survey AC-11, AC-12:
      …", "survey AC-12: the lift is read at each touch")
- [x] AC-13: Lifting the finger leaves the line surveyed and not approved, and nothing is dug.
      (check: `tests/touchInput.test.ts` › "survey AC-13: lifting the finger leaves the line
      surveyed…")
- [ ] AC-14: A tap on the seal, within `survey.touchSnap`, approves the line; a line that cannot be
      dug has no seal, and a tap at its end leaves it surveyed. (check: `tests/touchInput.test.ts` ›
      "survey AC-14: …"; `e2e/sandbox.spec.ts` › "survey AC-10, AC-14: …")
- [ ] AC-15: A tap on the compass while the end is held cancels the survey and leaves the canal alone.
      (check: `tests/touchInput.test.ts` › "survey AC-15: a tap on the canal end while held
      cancels…")
- [x] AC-16: A second finger landing during an aim turns it into a camera gesture, puts the line
      back where it was before that touch, and keeps the end held. (check:
      `tests/touchInput.test.ts` › "survey AC-16: …" (both))
- [x] AC-17: While the end is held, the pick-up look shows; it goes when the survey ends by
      approving, cancelling or undo. (check: `tests/touchInput.test.ts` › "survey AC-17: …" (the
      pick-up look); `tests/reachWash.test.ts`; `tests/surveyGuide.test.ts` › "survey AC-17: …";
      studio `reach-wash` contact sheet, approved by the owner 2026-12-23)
- [ ] AC-18: With a mouse or trackpad, a click on the land places the plan and digs nothing, a click
      on the seal, or again in the same spot, approves it, and a click elsewhere on the land places
      it there instead. This holds at the dock too, where the line snaps. (check: a
      unit test of the mouse survey; `e2e/sandbox.spec.ts`; the QA playthrough's mouse run)
- [ ] AC-19: On a phone-sized screen with touch, the QA playthrough picks up the canal end, aims by
      sliding and by tapping, and approves a line on its seal, using touches only; its screenshot while the end
      is held shows the parchment wash. (check: `qa/playthrough.spec.ts` › "QA touch playthrough of
      seed 7 on a phone"; its `phone-held` screenshot, `docs/changelog/touch-survey-held.jpg`)
- [x] AC-20: On touch, a tap on the lock or boat toggles the weir while the canal end is not held,
      and aims the line while it is. (check: `tests/touchInput.test.ts` › "survey AC-20: a tap on
      the lock works the weir…")
- [ ] AC-21: The compass shows at the canal end exactly when a survey can start or is in progress,
      and not while work is under way, water is in the canal or the canal is joined to the dock.
      (check: a unit test of when the compass shows)
- [ ] AC-22: A click or tap on the compass starts a survey, and another cancels it and leaves the
      canal alone, with mouse and touch alike. (check: a unit test; an `e2e/sandbox.spec.ts` step)
- [ ] AC-23: The seal shows exactly when a plan that can be dug is placed: not while aiming, not
      before the first aim, and never on a blocked or out-of-reach line. (check: a unit test of when
      the seal shows)
- [ ] AC-24: Releasing a press on the seal approves the line at once; its stamp and fading change
      nothing in the game, and it is gone within `survey.sealFade` seconds. (check: a unit test;
      `npm run fingerprint` before and after, compared with `cmp`)
- [ ] AC-25: The compass and seal are approved by the owner on their studio sheet before they go
      into the game, the compass on both grass and mud. (check: manual, `npm run studio:sheet`,
      sheet saved in `docs/studio`)
- [ ] AC-26: Both read at a glance on a phone at the default zoom, and the undo scrap is the only
      control on the screen. (check: manual, screenshots of the QA touch playthrough)
- [ ] AC-27: No controls hint shows on first load, and the undo scrap sits in the bottom-left corner
      from the first time it shows. (check: an `e2e/sandbox.spec.ts` step)
- [ ] AC-28: While the weir is open, filling or full, undo closes it and takes back no line; once the
      canal has drained, the next undo takes back the last line. (check: a unit test in
      `tests/game.test.ts`; an `e2e/sandbox.spec.ts` step on the scrap)
- [ ] AC-29: The scrap is at full strength while the weir is open, with or without a line dug, and
      dimmed while the canal drains or the crew works. A press while dimmed undoes nothing and nudges
      the lock. (check: `tests/undoButton.test.ts`)
- [ ] AC-30: Opening and closing the weir, by the lock or by undo, leaves the undo and redo history
      as it was. (check: a unit test in `tests/game.test.ts`)
- [ ] AC-31: Pressing the compass down changes nothing but its look; releasing on it, after any length
      of hold, turns the survey on or off once. (check: a unit test with mouse and touch)
- [ ] AC-32: A press on the compass that slides off, gains a second finger, is interrupted, or meets
      Esc or right-click leaves the survey as it was; a finger that slid off then pans or aims.
      (check: a unit test of each case)
- [ ] AC-33: Holding the seal digs nothing, and a press on it that is abandoned in any of the ways in
      AC-32 leaves the plan placed and not approved, except that a finger that slid off aims it
      anew. (check: a unit test of each case)
- [ ] AC-34: The drum stands at the canal end with its top level and above the banks, at the first end
      and after every line, on seeds 1 to 12; at the first end it stands clear of the gates, open or
      closed; and it fades out as the weir opens. (check: a unit test of where it
      stands; QA playthrough screenshots)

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

The compass and seal: `survey.compassSize` and `survey.sealSize` (their widths, in units),
`survey.drumRise` (how far the drum's top stands above the banks, in units),
`survey.compassFade` (seconds to fade in or out), `survey.compassSink` (how far the brass sinks when
pressed, in units) and `survey.sealFade` (seconds from release to
gone). All are read each frame, so a live change shows at once. Starting values are found in the
studio.

## Out of scope

- Teaching the camera gestures and the weir without words, now that the opening hint is gone.
- The FPS readout and the tuning panel, which are for development.
- Any change to working the weir: the lock and boat are already pressed in the world.
- A redo control in the world: Shift+Z stays the only redo.
- Branching canals; surveying from anywhere but the canal end.
- Redesigning the weir for touch: a tap toggles it as a click does, and nothing more.
- A phone-sized player camera in the look-dev studio.
- Making the whole game fit a phone: performance, layout and the tuning panel on touch.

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
- 2026-12-31: Requested. Every gameplay action is a thing in the 3D world, and the undo scrap is the
  only control on the screen. A brass compass at the canal end turns the survey on and off, and a
  red wax seal at the far end of a placed plan builds it. This replaces approving on the last stake.
- 2026-12-31: The seal is blank until pressed, as the request says, though its mock-up shows it
  already stamped.
- 2026-12-31: With a mouse, a click places the plan and a click on the seal builds it, the same as
  touch, though it is one click more than before.
- 2026-12-31: The compass fades out while no survey can start, rather than staying dimmed.
- 2026-12-31: A line that cannot be dug gets no seal, rather than a spoiled one.
- 2026-12-31: The opening controls hint is removed, not reworded: the compass is the only prompt.
  This settles the 2026-12-20 decision that the hint stays until something wordless replaces it.
- 2026-12-31: Requested. The undo scrap also drains the canal, so that every action can be undone
  with it. It closes the weir only; taking back the line is a second press.
- 2026-12-31: Undo still waits while the crew clears, digs or builds; it does not call them off.
- 2026-12-31: The compass and the seal act when released, not when pressed, so a press can be
  abandoned by sliding off. A long hold still counts, and a finger that slides off becomes an
  ordinary slide.
- 2026-12-31: The compass is set in the top of a raised stone drum standing in the canal end, not flat
  on the ground as first asked. The end is a trench whose banks would cut into a flat disc. Only the
  brass sinks when pressed.
- 2026-12-31: The seal's stamp is a crossed spade and pick: pressing it is what sets the crew digging.
- 2026-12-31: Trees, houses and bridges can hide the drum and the seal; neither shows through them. A
  bridge right over the canal end hides the drum altogether, and nothing marks it there.
- 2026-12-31: After the code audit: no survey can start once the canal has joined the dock. The game
  allowed it, though there was nowhere left to dig to.
- 2026-12-31: After the code audit: a mouse click on a line that cannot be dug is refused, as before,
  rather than placing a plan with no seal. On touch the line stays where the finger left it.

- 2026-12-31: Requested at the studio review. The pressed seal fades away; it does not crack and
  flake.

## Open questions

-
