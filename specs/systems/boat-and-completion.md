---
id: boat-and-completion
title: Boat and completion
status: built
owner:
updated: 2027-01-02
baseline: 0.0.13-alpha
code:
  [
    src/core/boat.ts,
    src/core/boatPose.ts,
    src/core/boatTrack.ts,
    src/core/water.ts,
    src/core/game.ts,
    src/core/lockRun.ts,
    src/core/config.ts,
    src/view/world.ts,
    src/view/structures.ts,
    src/view/goal.ts,
    src/view/people.ts,
    src/view/boatView.ts,
    src/view/cargoBoat.ts,
    src/core/wake.ts,
    src/core/wakeTrail.ts,
    src/core/waterArea.ts,
    src/view/boatWater.ts,
    src/view/boatWaterView.ts,
    src/view/ripples.ts,
    src/view/waterMesh.ts,
    src/studio/boat.ts,
    src/ui/panel.ts,
  ]
tests:
  [
    tests/boat.test.ts,
    tests/boatTrack.test.ts,
    tests/cargoBoat.test.ts,
    tests/lockRun.test.ts,
    tests/liveColours.test.ts,
    tests/water.test.ts,
    tests/wake.test.ts,
    tests/boatWater.test.ts,
    tests/game.test.ts,
    tests/world.test.ts,
    tests/goal.test.ts,
    tests/pathBridgesRun.test.ts,
    e2e/sandbox.spec.ts,
    qa/playthrough.spec.ts,
  ]
---

# Boat and completion

## Goal

The boat's journey is the payoff: it follows the water, and reaching the dock is the calm moment
of success. The boat itself is a horse-drawn canal boat of the 1780s and 1790s, so the thing the
player has been building for looks as if it belongs on the canal they built.

## Behaviour

### The boat

- **A working cargo boat** of the early Canal Mania, built to be hauled by a horse from the towpath.
  From far off it reads as one long, low, dark shape with a pale cloth over its middle; close to, it
  rewards a look.
- **The hull:** long, narrow and wooden, with full, rounded ends rather than a sharp point. Its sides
  are broad planks, curving in to an upright stem post at the bow and a stern post aft, black with
  tar below and bare weathered oak at the top strake, with a heavy rubbing strake along each side.
- **The hold:** most of the boat's length, open, with timber cross-beams. A canvas cloth on hoops
  covers part of it, sagging a little between them; barrels and sacks show in the open part.
- **The cabin:** one small, low, plain plank cabin near the stern, with a slightly curved roof and a
  short stovepipe. It gives no smoke.
- **The steering:** a big wooden rudder hung on the stern post, with a long curved tiller.
- **The towing mast:** a short, stout post standing in the front half of the boat, where the
  towrope is made fast. It is what says "horse-drawn", with no engine, funnel, sail or oars.
- **Nobody is on it:** no crew, steerer or passengers, at any time.
- **What it must not have,** as it came later: painted roses and castles or other bright
  decoration (its only paint is the muted trim under "A touch of colour"), lettering, an iron or steel hull, brass, an engine, or a long family cabin.
- **Its colours** are those of its materials: tar, oak, canvas, rope and iron, with a touch of
  weathered paint. They stand in the
  world's light, haze and cloud shade as the other man-made things do.
- **Its size:** 9 long and 1.6 wide, about three times as long as the boat it replaces and a little
  wider. Real boats were about ten times as long as they were wide; this is the size that looks in
  proportion on this canal. It goes under the bridges of seeds 1 to 12 without touching them, mast
  included, and its ends stay off the banks on the tightest bend.
- There is one boat on a map. It keeps its full detail at every distance, and fades out whole.
- It bobs slowly, as today.
- It is a new look, so the build pauses for it: the owner approves its studio sheet before it goes
  into the world (`docs/process/look-dev.md`). The sheet shows it on water, from both sides, beside
  a figure for scale, in the lock with its gates open and shut, and under a bridge.

### Its journey

- The boat waits in the always-full lock once the [opening](opening.md), in which it comes in and bumps
  the gates, is over (from the start with `opening.play` off), floating on the lock water: its bow just
  behind the shut gates, and its stern reaching out of the lock's open back into the supply canal.
  Clicking any part of the boat counts as clicking the weir.
- When the weir opens, the gates swing open as they do today, and are clear by the time the bow
  reaches them. The boat sets off once the fill front is a delay ahead of its bow, at its own steady speed, and its
  bow never passes the front.
- If the water stops short, the boat stops with its whole hull in deep-enough water, its bow just
  short of where the water gets too shallow or the dug canal ends. If there is no room for that, it
  stays in the lock.
- If the dug canal is joined to the dock and fully wet, the canal is **complete** (once) when the
  boat's bow reaches the dock. **The boat does not moor or slow down:** it glides past the quay at its
  steady speed and on along the outflow. Where the canal meets the outflow at an angle, it steers
  wide, taking the corner in one smooth curve that keeps off the quay and the stone lining where
  there is room.
- The crowd on the quay cheers from the moment the bow reaches the dock until it has gone. Nobody
  comes ashore.
- The boat fades out over the last stretch of the outflow, and has gone before its bow reaches the
  edge of the map.
- On completion a four-note chime plays and a banner, "The canal is open.", shows for a few
  seconds. (The dock's column of light goes out, and the dock is sealed in red wax, earlier: when the
  canal is joined.)
- Closing the weir at any stage fades the boat out and returns it to the lock, and completion resets.
- Wooden creaks and a low hush play while the boat moves.

### Steering

- **The rudder steers the boat.** The rudder and its tiller swing together about the stern post, as
  one piece: the blade towards the inside of the turn, the tiller's handle towards the outside. The
  sharper the turn, the further over they go. On a straight they lie in line with the hull.
- **The rudder leads, the boat answers.** The rudder starts to go over just before the boat begins to
  turn, and comes back to the middle as the boat straightens. It moves smoothly, and never snaps or
  flutters on a slightly wavy canal.
- **The stern swings.** The boat does not spin about its middle. It turns about a point in its front
  half, near the towing mast: the bow points into the bend, and the stern swings out wide behind it.
- Open canal has room for the full swing, even on the tightest bend the crew can dig. The swing
  softens only near a bridge or the open lock gates, where the stern would hit them. There the boat
  turns nearer its middle, just as much as it needs to, and eases in and out of doing so. At the
  quay it swings in full, unless a bridge stands close by.
- The rudder's swing is slightly larger than life, so that a gentle bend still moves the tiller
  clearly when seen close up. It is a detail for a player who zooms in: from the default camera it is
  the boat's own swing that shows.
- The rudder lies in the middle while the boat waits in the lock, and eases back there when the boat
  stops short.
- Nobody is seen steering: the tiller moves by itself.
- The rudder and tiller keep their approved shapes, but how they look when swung over is new. The
  build pauses for the owner to approve a studio sheet of the rudder in the middle and hard over to
  each side, from above and from astern.

### Sitting in the water

The boat looks afloat in the canal, not laid on top of it.

- **The waterline:** a narrow, soft-edged band of darker water hugs the hull all the way round, as
  if in the boat's own shade, and fades out into the canal's brown-green. The hull is already black
  tar there, so it is the water that darkens. The bare oak of the rudder is darker, as wet wood is,
  up to just above the water.
- The band is there whenever the boat is, waiting in the lock included. It follows the hull and the
  rudder as they turn, and stays at the water's surface while the boat bobs.
- **The wake:** while the boat moves, two thin, pale, broken lines of foam start one on either side of
  the rudder and spread in a narrow V. The boat is slow and heavy, so there is very little foam: the
  lines are faint, with no froth between them, and fade out within about a boat's length. From the
  default camera's distance the V can only just be made out, so it is clearer when the camera moves in
  to follow the boat.
- **The bow ripple:** while the boat moves, one faint ripple curls off each side of the stem, lifting
  a little away from the hull and gone before a quarter of the way down it, with next to no foam. It is
  a detail for close up. It comes and goes with the wake, and shares its strength.
- **Stirred water:** the water the boat leaves behind, between and just beyond the wake lines, is
  gently disturbed: soft, broad ripples that move slowly where they lie and settle as the wake fades.
  Their crests mirror a little of the sky, and here and there a tiny glint of sun brightens and fades
  on them; cloud shade dims both. They never flicker. They come and go with the wake, and share its
  strength.
- **Swells at the banks:** shortly after the boat passes, the water's edge along both banks rises and
  falls in slow, low swells. Only its height changes: nothing about how the water looks does. They
  linger for a little while, even once the boat has gone by or stopped, then settle. They share the
  wake's strength.
- The wake lies where the stern has been, so on a bend it curves along behind the boat. It grows as
  the boat sets off, and once the boat stops short it dies away where it lies. There is none in the
  lock before the boat sets off.
- Both lie on the water only: never on the banks, towpath, stone lining, lock or gates. Both fade out
  with the boat, at the end of the outflow and when the weir closes.
- The band and the wake are only a look. They change nothing about the water, the boat's path or its
  sounds, and are nothing to hover or click: a click goes through to whatever is beneath.

### A touch of colour

- A little traditional paint, dulled by weather: **red oxide** in a narrow rim on top of the cabin
  roof, along its edge, and a short band of **ochre** on the tiller near its handle. Everything else keeps its bare materials.
- It is a detail for close up, and matt, not glossy. From the default camera the boat still reads as
  one long, dark shape with a pale cloth.

The wake, the waterline and the paint are new looks, so the build pauses for them: the owner approves
their studio sheet before they go into the world (`docs/process/look-dev.md`). It shows the boat
waiting, under way on a straight and in a bend, from the side, astern and above, and at the game's
default and closest zoom. There is one of each on a map, and they keep their full detail at every
distance.

### What this replaces

The build updates these specs in the same change:

- [village-and-people](village-and-people.md), AC-5 included: no passengers arrive; the crowd on the
  quay cheers alone, as the boat passes.
- [towpath](towpath.md) AC-19 is retired, as the boat no longer moors. So is "the boat moors as
  usual" there: it passes as usual.
- `specs/README.md`: its 2026-12-20 decision that confirms passengers.
- [bridges](bridges.md) AC-5: the boat passes under with no passengers aboard.
- [look-and-feel](look-and-feel.md): man-made things keep their models, except the boat.

## Acceptance criteria

- [x] AC-1: The boat waits until the front is a delay ahead of its bow, and its bow never passes the
      front. (check: `tests/boat.test.ts` › "boat-and-completion AC-1: …")
- [x] AC-2: When the water is stopped by a crest, or the canal ends unjoined, the whole boat stays in
      deep water. (check: `tests/game.test.ts` › "boat-and-completion AC-2: …"; `tests/water.test.ts` › "boat-and-completion AC-2: …")
- [x] AC-3: The boat passes the dock only when the canal is joined and the water reaches it. It keeps
      its steady speed past the quay without stopping, and has faded out before its bow reaches the
      map edge. (check: `tests/boat.test.ts` › "boat-and-completion AC-3: …" tests)
- [x] AC-4: Completion fires once when the boat reaches the dock. (check: `tests/game.test.ts` › "boat-and-completion AC-4, AC-7: …")
- [x] AC-5: Nobody is aboard the boat or walks ashore from it at any stage. The crowd cheers from
      when the boat reaches the dock until it has gone. (check: `tests/world.test.ts` › "boat-and-completion AC-5: …")
- [x] AC-6: Closing the weir returns the boat to the lock from any stage, and clears completion.
      (check: `tests/boat.test.ts` and `tests/game.test.ts` › "boat-and-completion AC-6: …")
- [x] AC-7: A full run on a seeded map completes the canal, and the boat leaves the map. (check: `tests/game.test.ts` › "boat-and-completion AC-4, AC-7: …"; `e2e/sandbox.spec.ts` › "plays a full run…")
- [x] AC-8: The boat has a planked hull, hold with cargo and cloth, stern cabin with a stovepipe,
      rudder with a tiller, and towing mast. The owner approves its studio sheet before it goes into
      the world. (check: manual,
      `npm run studio:sheet`, approved by the owner 2026-12-30: `docs/studio/boat.jpg`;
      `tests/cargoBoat.test.ts`)
- [x] AC-9: At the default settings the waiting boat touches neither the lock's walls, its shut gates
      nor the supply canal's lining, and no gate touches it at any moment as the gates open and it
      leaves. (check: `tests/cargoBoat.test.ts` › "boat-and-completion AC-9: …")
- [x] AC-10: The whole boat, mast and stovepipe included, passes under every bridge touching neither
      masonry nor towpath, on seeds 1 to 12. (check: `tests/pathBridgesRun.test.ts` › "boat-and-completion AC-10, bridges AC-5: …")
- [x] AC-11: On the tightest bend the crew can dig, no part of the boat passes over the towpath or
      the offside bank. (check: `tests/cargoBoat.test.ts` › "boat-and-completion AC-11: …")
- [x] AC-12: Hovering or clicking any part of the boat, cloth and mast included, works as the boat
      does today. (check: `tests/world.test.ts` › "boat-and-completion AC-12: …")
- [x] AC-13: Changing `boat.length`, `boat.beam` or a boat colour live changes the boat at once,
      wherever it is, and hovering still shimmers it. Where it waits follows its new length at once,
      and where it stops from the next opening of the weir. (check: `tests/world.test.ts` › "boat-and-completion AC-13: …" tests; `tests/liveColours.test.ts`)
- [x] AC-14: In the game the boat reads as a period horse-drawn boat from the default camera, waiting
      in the lock, under way and passing the quay. (check: manual, QA playthrough screenshots
      approved by the owner 2026-12-30)
- [x] AC-15: Where the canal meets the outflow at an angle, the boat's heading turns with no jump.
      After a straight approach with no bridge within 12 of the dock, no part of the hull crosses the
      quay, its fenders or the stone lining at up to 20 degrees from the quay's side, or 50 from the
      other. (check: `tests/boatTrack.test.ts` ›
      "boat-and-completion AC-15: …" tests)
- [x] AC-16: While the boat turns, the rudder is over with its blade towards the inside of the turn
      and its tiller towards the outside, further over for a sharper turn, up to the tightest the crew
      can dig, and never past `boat.rudderMax`. On a straight and in the lock it lies in the middle,
      and it eases there once the boat stops. (check: `tests/helm.test.ts` › "boat-and-completion AC-16: …" tests; `tests/cargoBoat.test.ts`)
- [x] AC-17: Entering a bend, the rudder starts to go over before the boat's heading changes. It
      moves with no jump from one frame to the next, on seeds 1 to 12. (check: `tests/helm.test.ts` › "boat-and-completion AC-17: …" tests)
- [x] AC-18: As the boat turns, the point of the hull that moves straight ahead, with no sideways
      slip, is `boat.pivot` along it from the bow, so the stern swings wider than the bow. Only near
      a bridge or the lock gates, where the full swing would not fit, does that point move back, never
      past the middle, and with no jump in the boat's place or heading. Away from
      them, the quay included, it never does, even on the tightest bend. (check: `tests/boatSwing.test.ts` › "boat-and-completion AC-18: …" tests)
- [x] AC-19: With the new steering, AC-1, AC-2, AC-9, AC-10, AC-11 and AC-15 still hold, with the
      rudder counted as part of the boat wherever it swings. AC-9 also holds for a canal that bends as
      tightly as it can straight after the lock. (check: the tests those criteria name, with the rudder swept and that bend in AC-9’s)
- [x] AC-20: The owner approves the studio sheet of the rudder in the middle and hard over each way
      before it goes into the world. In the game the boat's swing shows from the default camera as it
      takes a bend, and the tiller's when zoomed in. (check: manual, `npm run studio:sheet` and QA
      playthrough screenshots of a bend, near and far, approved by the owner 2026-12-31:
      `docs/studio/rudder.jpg`, `docs/changelog/boat-rudder.jpg`)
- [x] AC-21: Changing `boat.pivot`, `boat.rudderMax`, `boat.rudderSwing` or `boat.rudderLead` live
      changes how the boat sits and steers at once, even in mid-bend. (check: `tests/helm.test.ts` and `tests/boatSwing.test.ts` › "boat-and-completion AC-21: …")
- [x] AC-22: A darker band of water surrounds the hull at the waterline whenever the boat shows, in
      the lock included. It turns with the boat, and stays at the water's surface as the boat bobs.
      (check: `tests/boatWater.test.ts` › "boat-and-completion AC-22: …")
- [x] AC-23: The wake shows only while the boat moves or just after: none while it waits in the lock,
      growing as it sets off, and gone soon after it stops. (check: `tests/boatWater.test.ts` › "boat-and-completion AC-23, AC-31: …")
- [x] AC-24: The wake starts at the stern and follows the path the stern took, on a straight and on
      the tightest bend, with no jump from one frame to the next. (check: `tests/boatWater.test.ts` › "boat-and-completion AC-24: …")
- [x] AC-25: On seeds 1 to 12, no part of the wake or the band reaches past the edge of the water it
      lies on, so none shows on a bank, the towpath, the stone lining, or the lock's walls or gates.
      (check: `tests/boatWater.test.ts` › "boat-and-completion AC-25: …")
- [x] AC-26: The wake and the band fade out with the boat, both at the end of the outflow and when the
      weir closes, and no old wake shows at the next opening. (check: `tests/boatWater.test.ts` › "boat-and-completion AC-26: …")
- [x] AC-27: The cabin roof's edge is red oxide and the tiller has an ochre band; no other part of the
      boat is painted. The rudder's oak is darker up to just above the water. (check:
      `tests/cargoBoat.test.ts` › "boat-and-completion AC-27: …" tests)
- [x] AC-28: Changing any setting listed under "New with the wake, waterline and paint" live changes
      the boat or its water at once, even under way. At 0, `boat.wake` and `boat.waterline` leave no
      trace. (check: `tests/boatWater.test.ts` › "boat-and-completion AC-28: …"; `tests/liveColours.test.ts`)
- [x] AC-29: The wake, band and paint change no gameplay: the boat's path, timing and steering are as
      before, and the wake and band add nothing to hover or click and never shimmer. (check: the existing boat, helm, swing and lock-run tests pass unchanged; `npm run fingerprint` identical
      before and after; `tests/boatWater.test.ts` › "boat-and-completion AC-29: …")
- [x] AC-30: The owner approves the studio sheet of the wake, waterline and paint before they go into
      the world, and then the boat in the game: waiting, under way, in a bend and passing the quay.
      (check: manual: the owner approved the studio sheet, then the boat in the game on the playtest page,
      2026-12-31)
- [x] AC-31: A faint ripple curls off each side of the bow, within the front quarter of the boat. It
      grows, fades and hides with the wake (AC-23, AC-26), stays on the water (AC-25), and at
      `boat.wake` 0 leaves no trace. (check: `tests/wake.test.ts` and `tests/boatWater.test.ts` › "boat-and-completion AC-31 / AC-23, AC-31: …")
- [x] AC-32: The water behind the boat stirs slowly, settles with distance, and grows, fades and hides
      with the wake (AC-23, AC-26), staying on the water (AC-25). At `boat.wake` 0 it leaves no trace.
      (check: `tests/boatWater.test.ts` › "boat-and-completion AC-32, AC-33: …"; manual, the owner's playtest,
      2026-12-31)
- [x] AC-33: Shortly after the boat passes, the water's edge along both banks rises and falls slowly,
      for about `boat.wakeLinger` seconds, after a stop too, and then lies still. The water's colour and
      shading do not change for it. It settles with the boat when the weir closes (AC-26), and at
      `boat.wake` 0 the edge never moves. (check: `tests/boatWater.test.ts` › "boat-and-completion AC-32, AC-33: …" and "AC-33, AC-25: under a
      bridge …"; manual, the owner's playtest on an iPhone, under the bridges)

## Tuning

`boat.speed`, `delay` (now measured from the bow), `minDepth`. `boat.unloadTime` goes, with the
mooring.

- `boat.bowClearance` becomes the water kept free ahead of the bow, 0.2 by default. It no longer
  includes half the hull, which comes from `boat.length`.

New. All are read when used, so a live change reshapes or recolours the boat at once, even under way:

- `boat.length` (9) and `boat.beam` (1.6): the hull's length and width. Where the boat waits follows them at
  once, and where it stops from the next opening of the weir.
- `look.boatHull` (tar), `look.boatTimber` (bare oak) and `look.boatCloth` (canvas). Starting values
  are settled in the studio.

New with the steering. All are read when used, so a live change shows at once, even in mid-bend:

- `boat.pivot` (0.33, from 0.25 to 0.5): how far along the hull from the bow the boat turns about.
  0.5 is its middle.
- `boat.rudderMax` (35 degrees): the furthest the rudder goes over to either side.
- `boat.rudderSwing` (1.5): how much larger than life the rudder's swing is on a gentle bend. 1 is
  true to life. It nears `boat.rudderMax` gradually, so a sharper bend always takes it further over.
- `boat.rudderLead` (1): how far the boat travels between the rudder starting to move and its heading
  starting to change.

New with the wake, waterline and paint. All are read when used, so a live change shows at once, even
under way. Starting values are settled in the studio:

- `boat.wake`: how strongly the wake, bow ripple and stirred water show, 0 to 1. 0 is none.
- `boat.wakeLength` (about 9): how far behind the stern the wake reaches before it has faded out.
- `boat.wakeLinger` (about 8): how many seconds the ripples stay along the banks after the boat passes.
- `boat.waterline`: how dark the band round the hull is, 0 to 1. 0 is none.
- `look.boatTrimRed` (red oxide) and `look.boatTrimOchre` (ochre): the two paints.

## Known limits

- The supply canal, quay and outflow leave only about 0.6 of water either side of the hull, so the V
  is cut off at the water's edge there. It has its full spread on the open canal. It does not lap or
  bounce back.

- The boat needs a canal of about 11.4 to come clear of the gates. On a shorter one it stays in the
  lock.
- Where a canal meets the outflow more sharply than AC-15 covers, or bends or passes under a bridge
  just before the dock, the hull may pass through the quay's edge or the stone lining as it turns.
  The boat still gets through and the canal completes. The angles were worked out by hand in the
  code audit, to within about 5 degrees.
- A `boat.length` or `boat.beam` set beyond the default in the panel may overhang the banks, lock or
  bridges. Nothing stops the boat for it.

- A bridge built on the tightest bend the crew can dig was worked out in the code audit to limit the
  boat to about 6 by 1. At 9 by 1.6 the hull may touch such a bridge. No test covers it.

## Out of scope

- Multiple boats or boat types (original spec §13).
- The horse, the towrope and the boat being towed: it still moves under its own power. A later spec.
- Mooring, and unloading cargo.
- Smoke from the stovepipe.
- The player steering the boat. It follows the canal by itself, as before.
- Wash or ripples from the rudder's swing, reflections of the
  boat, and any new sound.
- A crew or steerer.

## Decisions

- 2026-12-30: Requested. An English horse-drawn canal boat of the 1780s and 1790s replaces the
  low-poly boat, with no people on it. The owner's references are views of the Barton and Marple
  aqueducts, an engraving of Worsley Hall, an engraving of a covered barge with a stern cabin, and a
  photograph of a restored horse boat.
- 2026-12-30: It is a cargo boat, not a passenger packet boat with a long windowed cabin.
- 2026-12-30: The three passengers are removed from the game, and with them the walk ashore. The
  crowd on the quay still cheers. This replaces the passengers confirmed on 2026-12-20.
- 2026-12-30: The horse and the towrope wait for a later spec. The boat has its towing mast now.
- 2026-12-30: The boat is as long and narrow as today's lock, bends and bridges allow. The canal does
  not change to fit true proportions of about ten to one.
- 2026-12-30 (code audit): It is 6 long and 1 wide. A bridge on the tightest bend is what limits it.
  The lock is open at the back, so the stern may wait in the supply canal.
- 2026-12-30 (code audit): The gates keep today's speed. With the boat's start timed from its bow, they
  are clear before the bow gets to them.
- 2026-12-30 (code audit): Players' routes often meet the outflow at 30 to 70 degrees, where a boat
  6 long on the middle of the water would cut across the quay or lining. It steers wide instead.
- 2026-12-30: The owner tried 9 long and 1.6 wide in the game and found it more proportional. This
  replaces 6 by 1, and accepts that it may touch a bridge on the tightest bend.
- 2026-12-30: At 9 by 1.6 the hull clips the quay or lining at the sharper corners AC-15 first
  covered (35 degrees and more from the quay's side, 70 from the other). The owner kept the size and
  narrowed AC-15 to 20 and 50 degrees.
- 2026-12-30: Requested. The boat no longer moors. It passes the quay without stopping, and the crowd
  still cheers. This replaces the moorings confirmed on 2026-12-20.
- 2026-12-31: Requested. The rudder visibly steers the boat, and the boat turns as one steered from
  its stern does, not about its centre. This replaces the fixed rudder of 2026-12-30.
- 2026-12-31: It turns about a point a third of the way back from the bow, with the stern swinging
  out, not about the stern itself.
- 2026-12-31: On bends too tight for the full swing, the swing softens. The boat keeps its size and
  stays off the banks.
- 2026-12-31: The rudder's swing is slightly exaggerated, up to about 35 degrees.
- 2026-12-31 (code audit): The banks have room for the full swing on every bend the crew can dig. Only
  bridges and the open lock gates can be too tight, so only they soften it.
- 2026-12-31: The stern keeps its full swing at the quay, even if AC-15's angles had to narrow for it.
  The code audit worked out by hand that they need not: 20 and 50 degrees still clear, by about 0.06
  and 0.10.
- 2026-12-31: The rudder is a detail for close up. It keeps its approved size and 35 degrees, though
  its movement is hard to see from the default camera.
- 2026-12-31 (code audit): A plain 1.5 times larger than life would leave the rudder hard over on
  most bends. It nears its furthest gradually instead, so only gentle bends are exaggerated.
- 2026-12-31: Requested. The boat is grounded in the water with a subtle V of foam at the stern and a
  darkened waterline, and gets a splash of traditional colour in muted ochre and red oxide.
- 2026-12-31: The waterline darkens the water round the hull and wets the oak rudder. The hull keeps its
  approved tar black, on which a darker band would not show.
- 2026-12-31: Red oxide goes on the edge of the cabin roof and ochre on the tiller, and nowhere else.
- 2026-12-31: The wake can just be made out from the default camera, and rewards zooming in.
- 2026-12-31 (studio review): The wake starts either side of the rudder, not as a line behind it, and
  a slow boat makes very little foam. This replaces the froth behind the rudder.
- 2026-12-31 (studio review): A faint ripple curls off each side of the bow. This replaces leaving a
  bow wave out.
- 2026-12-31 (studio review): The water left behind the boat is stirred, with a little movement.
- 2026-12-31 (studio review): Soft sky reflections and tiny sun glints ripple on it as the boat passes.
- 2026-12-31 (studio review): Ripples reach the banks and linger a little after the boat passes. This
  replaces leaving waves on the banks out.
- 2026-12-31 (studio review): At the banks there are only slow swells, the water's height changing
  against the edge, with no change of texture. The wake itself stays as it was.
- 2026-12-31 (code audit): The camera follows a moving boat at about half its default distance. The
  wake is still judged at the default distance, so it shows more strongly while the camera follows.
- 2026-12-31 (code audit): The roof is a thin sheet, so its red is a rim painted on top. The cabin
  keeps its approved shape, and the red need not show from level side on.
- 2026-12-20: The "The canal is open." banner stays for now. It is to be replaced by something
  that is not on-screen text, still to be designed.
- 2026-12-20: Levels are still to come; the sandbox is for the alpha only. Moorings, passengers,
  the crowd and the outflow are confirmed, replacing the original design.

## Open questions

- What happens after completion once levels exist: the original spec's soft "next level" prompt,
  or something else?
- What replaces the completion banner?
