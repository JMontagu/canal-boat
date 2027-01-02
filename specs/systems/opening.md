---
id: opening
title: Opening
status: built
owner:
updated: 2027-01-02
code:
  [
    src/core/opening.ts,
    src/core/config.ts,
    src/view/openingCamera.ts,
    src/view/comeDown.ts,
    src/view/glint.ts,
    src/view/inkTrail.ts,
    src/view/glintFlight.ts,
    src/view/surveyGuide.ts,
    src/view/cameraRig.ts,
    src/view/boatView.ts,
    src/view/boatWaterView.ts,
    src/view/canalEnd.ts,
    src/view/cargoBoat.ts,
    src/view/goal.ts,
    src/view/world.ts,
    src/ui/startMenu.ts,
    src/ui/paperSlip.ts,
    src/ui/loadingScreen.ts,
    src/ui/audio.ts,
    src/ui/panel.ts,
    src/ui/press.ts,
    src/ui/touchInput.ts,
    src/main.ts,
    index.html,
  ]
tests:
  [
    tests/opening.test.ts,
    tests/openingCamera.test.ts,
    tests/openingTrace.test.ts,
    tests/comeDown.test.ts,
    tests/cameraRig.test.ts,
    tests/audio.test.ts,
    tests/glint.test.ts,
    tests/loadingScreen.test.ts,
    tests/canalEnd.test.ts,
    tests/config.test.ts,
    tests/panel.test.ts,
    tests/press.test.ts,
    tests/touchInput.test.ts,
    e2e/opening.spec.ts,
    qa/playthrough.spec.ts,
  ]
---

# Opening

## Goal

The first moments of the game tell a short story that shows the player what it is about, with no
instruction: here is a laden boat, the canal stops just past its lock, that golden light is where it
must go, and this glowing ring is where you begin.

## Behaviour

### The storyboard

![Storyboard](opening-storyboard.svg)

The drawing shows the order, framing and meaning of each beat, not the finished look. Where it and
the words differ, the words win. Times run from the press that starts the game.

| Beat                     | Time           | The picture                                                                                                                                           | What the player learns                           |
| ------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 1 The start menu         | before 0       | "Start game" on parchment, a stamped wax seal above it. Pressed, the button sinks; the wax goes into the page and leaves its print.                   | Pressing wax sets things going.                  |
| 2 The canal and the lock | 0 to 1.5       | A close, still shot from the bank: quiet water, shut gates. No sky, no boat, no sound.                                                                | This is a canal, and it is closed.               |
| 3 The boat               | 1.5 to 4       | A laden boat slides in, close by, heading for the gates.                                                                                              | The canal is for a boat, with a load to deliver. |
| 4 The bump               | 4 to 4.5       | The bow lightly bumps the shut gates with a soft thud, and the boat drifts back a touch.                                                              | It wants to go on, and can't.                    |
| 5 The empty canal        | 4.5 to 6.5     | The camera starts to rise and sees over the gates: a short dry cut, then only grass.                                                                  | There is no canal beyond. It is unfinished.      |
| 6 The wide view          | 6.5 to 8.75    | The same rise carries on back, up and round until the golden light stands straight beyond the canal's end, with the hill between. The land opens out. | The goal, and what is in the way.                |
| 7 A golden glint         | 9.25 to 11.25  | After a still moment, a spark leaves the light. As it comes down it trails a faint line of survey ink to the canal's end.                             | The canal is drawn onwards from here.            |
| 8 Your turn              | 11.25 to 12.25 | Where the glint lands, the brass ring fades in and glows as the ink fades away.                                                                       | Press here.                                      |
| 9 Down to work           | in play        | On the first press of the ring, the camera comes down and settles into the gameplay view.                                                             | The planning starts here, close to the land.     |

**Where the camera is.** The two small maps under the frames show it. Figures are in units (the boat
is 9 long), and are starting points to settle in the game:

- **Beats 2 to 4:** on the bank, about 1.5 back from the water's edge, 2 above the water and 7 short
  of the gates, turned in towards them (about 23 degrees, and on a wide screen `opening.startTurn`
  further left, for more of the canal and lock) and tilted down (about 31). The gates and
  lock walls make a band across the picture. The boat comes from behind and passes close on our left,
  just below us. On a phone held upright the camera starts nearer the water and turns in a little
  further than aiming at the gates would, so that the lock's wall keeps to the picture's edge.
- **Beat 5:** rising, without stopping, near a point about 7 up and 17 short (it may pass a few units
  above it), behind the boat's stern and over the canal, straightening to face along it and looking over the gates to the dry cut.
- **Beats 6 to 8:** about 30 up and 40 behind the canal's end, on the straight line that runs from the
  dock's light through the canal's end. That line lies about 35 degrees off the canal's own, to one
  side or the other depending on the map.

**How it moves.** The boat moves first, then the camera: the thud is what sets the camera going. It
makes one slow, unbroken rise, from just after the thud to the closing view. It gathers to a single
peak speed, about 18 units a second, and eases to rest, with no pause or slowing on the way:

| Beats  | The camera                                                                             |
| ------ | -------------------------------------------------------------------------------------- |
| 2 to 4 | Still. Only the boat moves.                                                            |
| 5      | Starts to rise, gathering speed, and passes over the gates so the empty canal is seen. |
| 6      | Carries on back, further up and round to face the light, and eases to rest.            |
| 7      | Still, so that only the glint moves.                                                   |
| 8      | Still, as the ring lights. It waits there until the player does something.             |
| 9      | Comes down, in and round to the gameplay view, and settles.                            |

### How it plays

- **The start menu:** once the world is ready, the loading page's "Loading..." gives way to a menu on
  the same parchment: a button, "Start game", with a red wax seal centred above it, already stamped with the
  survey's crossed spade and pick. The game waits
  there for as long as the player likes.
  - **The button and the seal are one control.** Holding either pushes the button in and squashes
    the wax a little, together.
  - It follows the survey seal's rules: released on it, the game starts; slid off, the button rises,
    the wax is as it was and nothing starts. Space and Enter start it as soon as they are pressed.
  - Once released, the button stays in and the wax sinks into the page, in under half a second,
    leaving the print that an approved line's seal leaves in the dirt. Then the page quickly fades to
    beat 2, the print with it. The opening's clock starts with the fade.
  - The press wakes the sound, so the thud can be heard.
- **The glint** is one small spark of the dock light's own gold. It leaves the light where it shows above the hill,
  drifts through the air in an arc that clears the hill, like a spark from a fire, and turns into the ring as it lands
  on the canal's end about two seconds later. As the light stands straight behind the canal's end, the
  arc swings out to the side, so that it is seen as a curve and not a straight drop. There is one, it shows only here, and it makes no
  sound.
- **The ink trail:** over the glint's last stretch, as it comes down ahead of the canal's end, a faint
  line in the survey's ink appears on the ground beneath it and runs to the canal's end. It lies
  straight ahead of the canal's end, and the glint curves round to come down along it, with no kink.
  It is a single short stroke, with no banks, stakes, wash or seal, and stops well short of the hill, so it shows that the canal is drawn
  without suggesting a route. It fades away as the ring fades in. It is only a look: nothing is
  surveyed, and there is nothing to press or undo.
- **Skipping:** any press, tap or key once the opening has started eases the camera and the boat to
  their places in about a second, with no glint or ink, and the ring fades in at once. That press does
  nothing else.
- **One shot:** there is no cut or jolt from the first frame to the last. The camera looks the way the
  boat must go throughout, turned in a little while it is on the bank, with the gates always in
  the picture, across its upper part at first. As it rises it swings round to one side, to
  look past the canal's end to the light. Nothing is drawn over the world.
- **The boat** comes from out of sight to one side, as if from beyond the map, with its usual wake
  and waterline, and without a sound. Where exactly it
  starts depends on the camera, not on the map's edge, so the opening lasts the same time on every map.
- **The thud is the only sound** until play begins. There is no water, creak or wind before or after
  it. The game's usual sounds start as play begins, when a survey can first be started, or as soon as
  a skip has ended the opening.
- **The bump:** the boat has almost stopped when its bow touches the gates, with one soft, low, wooden
  thud. The gates don't open or give. The boat drifts back a little, far enough
  to be seen (about 0.8), then eases forward to rest exactly where it waits today, just short of the
  gates. It rocks slowly from side to side until the rock dies away. It is gentle: a laden
  boat nudging, not a crash.
- **The ring** is the last thing to appear, and the only thing asking to be pressed. It fades in with
  its usual golden glow, the same gold as the light.
- **The closing view** looks from high above the canal's end straight towards the dock's light. The
  light stands at the top of the picture and the ring below it, one above the other, with the hill
  between them and the boat in its lock to one side of the ring. On a narrow screen the view may turn
  a few degrees towards the boat, to keep all of it in the picture. So the boat, the ring and the whole
  light are in the picture together on every screen, and a phone held upright sees the same film as a
  laptop. The camera rests there until the player acts.
- **Coming down:** when the player first turns the survey on, by letting go of the ring, the camera
  comes down and in, swinging back to the canal's own line, and settles into the **gameplay view**:
  the view the game opened on before there was an opening, about 25 up. It is one smooth move with no
  jump.
  - The player can aim at once. The camera keeps coming down, and the survey line stays under the
    cursor or finger as the land moves beneath it. Placing the line or cancelling the survey doesn't
    stop the camera either.
  - A press on the ring or the seal meanwhile counts if the cursor or finger itself stays still, even
    though the ring or seal moves on the screen beneath it.
  - If a line is approved meanwhile, the camera settles into the gameplay view first, and then follows
    the crew as usual.
  - Moving the camera themselves, before or during the move, cancels it for good. So does opening
    the weir first, when the camera follows the water and boat as usual.
- **The view is never blocked:** the camera does not pass through the ground, a tree, a building, a
  bridge, the lock or the boat.
- **During the opening** nothing in the world can be hovered, pressed or surveyed, and the camera
  cannot be moved.
- **When it plays:** at every page load. Making a new map from the tuning panel does not play it
  again: the boat is then in the lock and the ring at the canal end from the start.
- **A rough moving version came first,** with only the camera and the boat moving, as a still
  storyboard can't show speed. The owner has played it and judged every part, and the rhythm in this
  spec is the result. The build makes these changes and goes on, with no further pause for the rhythm.
- The boat, lock, light and ring keep their approved looks. The start menu and the
  glint are new looks, so the build pauses for them: the owner approves their studio sheets before
  they go into the game (`docs/process/look-dev.md`). There is one of each, and neither simplifies
  at a distance.

### What this changes

The build updates these specs in the same change:

- [look-and-feel](look-and-feel.md): the loading screen becomes the start menu, and the world
  takes input once the opening is over (its AC-20 and AC-21, and the start button in its Out of
  scope). Its measured "opening view" stays the gameplay view, so old and new figures can be compared.
- [boat-and-completion](boat-and-completion.md): the boat waits in the lock once the opening is over,
  not from the start.
- [survey](survey.md) AC-21: the ring does not show during the opening, as no survey can start. While the
  camera comes down, a press on the ring or seal goes by the cursor or finger alone.
- [camera-and-controls](camera-and-controls.md): the camera moves by itself during the opening and
  as it comes down on the first survey.
- [audio](audio.md): a new one-shot, the boat's soft thud; and the usual sounds, the wind included,
  wait until play begins.

## Acceptance criteria

- [x] AC-1: Once the world is drawn, the start menu shows "Start game" with a stamped wax seal centred
      above it, and nothing starts until either is pressed, by mouse, touch, Space or Enter. Holding either
      sinks the button and squashes the wax; sliding off undoes both and starts nothing. Releasing
      it, or pressing Space or Enter, sinks the wax into the page, leaving its print, starts the
      opening and wakes the sound. (check: `tests/loadingScreen.test.ts`; `e2e/opening.spec.ts`)
- [x] AC-2: When the start menu starts to fade, no boat, ring or undo scrap shows, and no sky,
      horizon or dock light is in the picture, on seeds 1 to 12, on a laptop and a phone held
      upright. (check: `tests/openingCamera.test.ts`; `qa/playthrough.spec.ts` › "QA the opening…", `2-first`)
- [x] AC-3: The boat enters from outside the picture, moves along the middle of the supply canal,
      slows gently, touches the gates once without passing into them, drifts back about
      `opening.recoil`, and eases to rest exactly where it waits for the weir, without touching again. It makes no sound but the thud. (check: `tests/opening.test.ts`, `tests/openingCamera.test.ts` on seeds 1 to 12)
- [x] AC-4: The camera rises, tilts up and swings round with no jump in place or direction from one frame to the
      next, the handover to the player included. (check: `tests/openingCamera.test.ts`)
- [x] AC-5: The end of the dry cut comes into the picture before the dock's light does. (check:
      `tests/openingCamera.test.ts` on seeds 1 to 12; `qa/playthrough.spec.ts` › "QA the opening…", `5-dry-cut`)
- [x] AC-6: The whole of the boat, the ring and the dock's column of light is in the closing view, the
      column straight above the ring to within a tenth of the picture's width, on a laptop and on a phone held upright. Land and trees hide no more than
      the lowest fifth of the column. All on seeds 1 to 12. (check: `tests/openingCamera.test.ts`; `qa/playthrough.spec.ts` ›
      "QA the opening…", `6-wide` and `9-play`)
- [x] AC-7: The camera never goes inside the ground, a tree, a building, a bridge, the lock or the
      boat, and never comes within 1 of any part of the boat, on seeds 1 to 12. (check: `tests/openingCamera.test.ts` on seeds 1 to 12)
- [x] AC-8: The glint leaves the dock's light `opening.glintDelay` seconds after the camera and the boat have stopped (the boat may still be rocking) and
      lands on the canal's end, passing through no land or tree, and the ring then fades in there. A survey can start from then on and not
      before. (check: `tests/glint.test.ts` on seeds 1 to 12, `tests/opening.test.ts`; `e2e/opening.spec.ts`)
- [x] AC-9: During the opening any press, tap or key skips to the closing view within about a second,
      with no cut, and does nothing else, then or later: it works no weir, starts no survey and moves
      no camera. (check: `tests/opening.test.ts`, `tests/openingCamera.test.ts`, `tests/loadingScreen.test.ts`; `e2e/opening.spec.ts`)
- [x] AC-10: The first time the survey is turned on, the camera comes down to the gameplay view, without
      a jump, and ends exactly where the game starts with `opening.play` off. It happens once, and not if the player has moved the camera or opened the weir. (check: `tests/comeDown.test.ts`)
- [x] AC-11: The opening plays at every page load, and not when a map is regenerated. (check: `e2e/opening.spec.ts`)
- [x] AC-12: The start menu's only words are "Start game", and no words or overlay show from when it
      has faded to the end of the opening, apart from the development FPS readout. (check: `e2e/opening.spec.ts`)
- [x] AC-13: After the opening, played out or skipped, the game is in the same state as if it had never played: seeds 1 to 12
      play through exactly as before. (check: `npm run fingerprint`, compared with `cmp`; `tests/openingTrace.test.ts`)
- [x] AC-14: The owner approves the studio sheets of the start menu, at rest, pressed and released, on a laptop
      and a phone, and of the glint with its ink trail, before they go into the game. (check: manual, `npm run studio:sheet`; approved 2027-01-02, `docs/studio/start-menu.jpg` and `docs/studio/glint.jpg`)
- [x] AC-15: The owner approves the opening in the game against the storyboard, on a laptop and on an
      iPhone, where it runs smoothly. (check: manual, the owner's playtest, approved 2027-01-02)
- [x] AC-16: One soft thud sounds as the bow touches the gates, and none if the opening is skipped
      before then. The boat then rocks slowly, the rock dying away with no jump into its usual bob, and
      no part of it touches the lock walls or lining. (check: `tests/opening.test.ts`, `tests/audio.test.ts`)
- [x] AC-17: The glint's last stretch leaves a line of survey ink on the ground, about
      `opening.inkLength` long, ending at the canal's end. It has gone once the ring has faded in, never
      shows if the opening is skipped, and starts no survey and adds nothing to undo. (check: `tests/glint.test.ts` on
      seeds 1 to 12, `tests/opening.test.ts`; `qa/playthrough.spec.ts` › "QA the opening…", `7-ink`)
- [x] AC-18: At the default settings the opening lasts between 11.75 and 12.75 seconds, the same on a laptop
      and on a phone held upright, from the start menu's press to the ring having faded in, on seeds 1 to 12. (check: `tests/opening.test.ts`; no beat depends on the map or the screen)
- [x] AC-19: The camera is still until the thud, then makes one unbroken rise to the closing view, and is
      still from beat 7 until the player acts. Its speed changes smoothly, climbing to a single peak and
      falling to rest, with no slowing in between. The dry cut is in the picture for at least 3.5 seconds
      of the rise, on seeds 1 to 12. (check: `tests/openingCamera.test.ts` on seeds 1 to 12)
- [x] AC-20: The owner approves the rhythm of a rough moving version, on a laptop and a phone held
      upright, before the glint, the ink trail, the start menu or any polish is built. (check: manual,
      the owner played it in the game and judged every part, 2027-01-02; no further pause)
- [x] AC-21: From the start menu's press until play begins, the thud is the only sound: no water,
      creak or wind. The game's usual sounds start once play begins, after a skip too. (check: `tests/audio.test.ts`; `tests/opening.test.ts` for a skip)
- [x] AC-22: While the camera comes down, the player can aim, place, approve and cancel the survey line, by mouse
      and by touch, and none of these stops the camera. The line being aimed stays under the cursor or finger, still or moving, and a press
      on the ring or seal with a still cursor or finger always counts. After an approval the camera follows the crew only once it has settled. (check: `tests/comeDown.test.ts`, `tests/press.test.ts`, `tests/touchInput.test.ts`; `e2e/opening.spec.ts`)

## Tuning

New, in an Opening group:

- `opening.play` (on): whether the start menu and the opening show at page load. Development and
  tests turn it off.
- The menu's fade is the loading screen's: `look.loadingFade` (0.6 s).
- `opening.hold` (about 1.5 s): how long the empty lock is held before the boat comes into view.
- `opening.boatTime` (about 2.5 s): from the boat coming into view to its touching the gates.
- `opening.recoil` (about 0.8): how far the boat drifts back from the gates.
- `opening.settle`: how far the boat rocks after the bump. 0 is none.
- `opening.rise` (4.25 s): how long the camera's one rise takes, beats 5 and 6. It replaces
  `opening.floatUp` and `opening.floatBack`.
- `opening.midHeight` (7) and `opening.midBack` (17): the point the rise passes near in beat 5.
- `opening.glintDelay` (about 0.5 s): the stillness before the glint leaves the light.
- `opening.glintTime` (about 2 s): how long the glint takes to reach the canal's end.
- `opening.inkLength` (about 8): how long the ink trail is, in units. 0 is none.
- `opening.ringFade` (about 1 s): how long the ring takes to fade in this once. Its usual fade is much
  quicker.
- `opening.startBack` (7), `opening.startAside` (1.5), `opening.startHeight` (2) and
  `opening.startTilt` (31 degrees): the first view, from the gates, from the water's edge, above the water
  and its tilt down. An upright phone starts nearer the water than `opening.startAside`.
- `opening.startTurn` (6 degrees): how much further left the first view turns on a wide screen. It eases
  away as the window narrows, and does nothing on an upright phone.
- `opening.endBack` (40), `opening.endHeight` (30) and `opening.endTilt`: the closing view, behind the
  canal's end on the light's line, above the water, and its tilt down. The build settles the tilt by
  measuring AC-6.
- `opening.comeDown` (about 2.5 s): how long the camera takes to come down to the gameplay view.

All are read when used. A press skips the opening, so in practice a change is seen the next time the
page loads; `opening.comeDown` applies at once. None changes anything in the world.

## Known limits

- The closing view shows some of the survey sheet beyond the map, and may show a little of the map's near
  edge at the foot of the picture.
- The gameplay view shows only the foot of the dock's light, and none of it on a phone held
  upright. So the light leaves the picture as the camera comes down, and the player pans to find it.
- On a phone held upright, the boat may leave the picture for a moment half way up the rise.
- On a seed beyond 1 to 12, a tall tree on the hill may hide more of the light. That is accepted.
- On an iPhone with its ringer switched to silent, the opening has no sound.

## Out of scope

- Showing how to press the seal on a plan, open the weir or move the camera. The opening shows the
  goal, the problem and where to begin; the rest is found by playing.
- Replacing the "The canal is open." banner.
- A horse, towrope or crew bringing the boat in.
- Music, and any sound but the thud. Recorded sounds are a later spec of their own.
- Saved games, and anything else on the start menu: settings, credits, or a choice between continuing
  and a new game.
- Replaying the opening on request.

## Decisions

- 2027-01-01: Requested. The game opens on a tight, low shot of the lock with no boat. The boat
  glides past the camera to the lock as the camera rises and tilts up to the dock's light, and the
  ring fades in a few beats later.
- 2027-01-01: "The compass" in the request is the brass ring at the canal end. It replaced the
  compass on 2026-12-31 ([survey](survey.md)).
- 2027-01-01: After loading, the player confirms the start. Browsers allow no sound before a press,
  so this also lets the boat's creaks be heard. It replaces the look-and-feel spec's "no start button".
- 2027-01-01: It plays at every page load, and lasts about 14 seconds.
- 2027-01-01: The camera settles low behind the boat, then drifts up to today's view once the player
  starts the first survey.
- 2027-01-01: Requested. The spec is built round a storyboard, which has to tell a story and
  introduce the game's mechanics in a few seconds.

- 2027-01-01: After loading there is a start menu: a "Start game" button with a wax seal beside it.
  Pressing either sinks the button and stamps the seal, and the page quickly fades to the opening.
  This replaces a seal with no words, and is the one exception to the opening having no text.
- 2027-01-01: A golden glint runs from the light to the canal's end and becomes the ring. It was
  chosen over survey ink drawing itself towards the light.
- 2027-01-01: The glint travels through the air, so it gives nothing away about the route.
- 2027-01-01: Any press skips the opening once it has started.

- 2027-01-01: The start menu doesn't show the game's name.
- 2027-01-01: The camera starts on the bank, sees the boat pass side-on, then swings in behind it.
- 2027-01-01: The boat stops just short of the gates with a last creak and a slow rock. It does not
  nudge them.
- 2027-01-01 (code audit): From just above the boat the hill hides nearly all of the light, so the
  camera rises to about 12. This replaces "rises a little", and settling low behind the boat.
- 2027-01-01 (code audit): An upright phone can't hold the ring and the light in one picture from
  behind the boat. There the light shows briefly and the camera settles on the boat and ring.
- 2027-01-01 (code audit): Opening the weir before the first survey cancels the drift up.
- 2027-01-01: The drift up ends at today's opening view exactly, though the light leaves the picture.
- 2027-01-01: Requested. The glint trails a faint, short line of survey ink over its last stretch, to
  show that the canal is drawn. This brings back a little of the ink the glint had replaced.
- 2027-01-01: Requested. The pace is tightened, to about 11 seconds from the 14 first chosen.

- 2027-01-01: The storyboard's first frames didn't show where the camera was. They are redrawn from
  one position on the bank, looking along the canal, with a plan and a side view of its path.
- 2027-01-01: The camera faces along the canal throughout, so forward always means towards the goal. It
  lifts while the boat is still passing, and goes above it, not round it. This replaces seeing the
  boat side-on and swinging in behind.
- 2027-01-01: The camera felt flat, so it gets contrast and rhythm: it starts at water level close to
  the gates, sweeps up fast over the boat, slows over the dry cut, and glides in to the ring.
- 2027-01-01: The build pauses for the owner to approve a rough moving version before any polish.
- 2027-01-01 (code audit): From water level the lock's near beam hides the gates and the hull, and the
  boat's canvas is under 1 high, so it can't tower over us. The camera starts 2 up and 7 short, looking
  down a little on the boat.
- 2027-01-01 (code audit): An upright phone gets up to 13 seconds, as it has one more turn to make.
- 2027-01-01: Requested. The opening is three simple moves: a close shot of the canal and lock with
  creaking heard; the boat comes in and lightly bumps the lock with a soft thud; the camera floats up to
  reveal the empty canal beyond, then back and further up to the wider scenery. This replaces stopping
  short of the gates, and the fast sweep while the boat passes. The glint, ink and ring follow as before.
- 2027-01-01: Requested. The fade in starts with the gentle sound of water, and the boat's creak then
  layers over it.
- 2027-01-01 (code audit): The boat waits only 0.05 from the gates, too little for a drift back to be
  seen, so it drifts back about 0.8 and eases forward again. The wind is held back until the camera
  floats up.

- 2027-01-01: Requested, from playing the rough version. The camera settles on the line from the dock's
  light through the canal's end, about 30 up and 40 behind it, the same on every screen. Measured on seeds 1 to 12,
  the boat, the ring and the whole light then fit on a laptop and an upright phone, and at most 8% of the
  light is hidden. This replaces the closing view along the canal, the phone's turn to the light and back,
  its extra 2 seconds, and the glide in to the ring.
- 2027-01-01: Requested. On the first press of the ring the camera comes down to the gameplay view. This
  replaces the drift up. It ends at the same view as before, chosen over one still facing the light.
- 2027-01-01: The camera keeps coming down if the player aims meanwhile. Chosen over stopping, and over
  waiting for the first line.
- 2027-01-01: The opening stays at about 11 seconds, so the last rise sweeps rather than floats.
- 2027-01-01: The first shot, the boat, the bump and the sound are judged again with the new camera.
- 2027-01-01 (measured in the rough version): the first view tilts 31 down, not 33, to clear the bump of
  the picture's top edge, and the near-pause is 17 short of the gates, not 15.
- 2027-01-01: If a line is approved while the camera is coming down, it settles first and then follows the
  crew. Chosen over following at once.
- 2027-01-01 (code audit): On a narrow screen the closing view turns up to about 3 degrees towards the
  boat. The glint swings out to the side. A press made while the camera moves goes by the cursor or finger, not by
  how the ring or seal moves on the screen.

- 2027-01-02: The owner has played the rough version and judged every part of it, so the next build
  doesn't pause for the rhythm again. The coming down is approved as built, at 2.5 s.
- 2027-01-02: The camera makes one slower, unbroken rise of 4.25 s, and still passes over the gates so
  the dry cut is seen before the light. This replaces two rises with a near-pause between them. Its
  peak speed falls from about 30 to 18 units a second.
- 2027-01-02 (code audit): One setting, `opening.rise`, times the whole rise, as only the sum of the two
  old ones would matter.
- 2027-01-02: The dry cut's 3.5 s counts all the time it is in the picture during the rise, even once
  the light shows.
- 2027-01-02: The opening lasts about 12.25 seconds, to make room for the slower rise. This replaces
  about 11.
- 2027-01-02: The thud is the only sound until play begins. This removes the water, the creaks, the held-back wind
  and `opening.creakDelay`. Recorded sounds are a later spec of their own.
- 2027-01-02: On an upright phone the first view starts nearer the water and turns in a little further,
  as built. That the boat may leave the picture for a moment half way up the rise is accepted.
- 2027-01-02: On a skip the ring starts to fade in from the press itself, so a skip takes a second in
  all. Chosen over waiting for the camera to arrive.
- 2027-01-02: Requested. The start menu's seal rests already stamped, and on release the wax sinks into
  the page and leaves its print, as in play. This replaces a blank seal that takes its stamp when
  pressed.
- 2027-01-02: Requested. The start menu's seal sits centred above the button, not beside it, and is
  larger.
- 2027-01-02: Requested. The button is a hand-cut slip of laid paper with an inked double border, its
  words in Caslon (embedded, so the same on every device). It lifts a little under a mouse, lies flat
  when held, and has a heavier border with keyboard focus. This replaces a raised, rounded button.
- 2027-01-02: Requested, from the playtest. On wide screens the first view turns 6 degrees further left,
  so that more of the canal and lock shows. Narrow screens are unchanged.
- 2027-01-02: The owner approved the opening in the game after their playtest.

## Open questions

-
