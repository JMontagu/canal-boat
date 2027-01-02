---
id: look-and-feel
title: Look and feel
status: built
owner:
updated: 2027-01-02
baseline: 0.0.13-alpha
code:
  [
    src/core/clock.ts,
    src/view/materials.ts,
    src/view/terrainMesh.ts,
    src/view/sky.ts,
    src/view/lighting.ts,
    src/view/trees.ts,
    src/view/flowers.ts,
    src/view/grass.ts,
    src/view/waterMesh.ts,
    src/view/village.ts,
    src/core/nature.ts,
    src/core/config.ts,
    src/studio/subjects.ts,
    src/studio/stage.ts,
    src/view/shimmer.ts,
    src/view/inkTextures.ts,
    src/view/goal.ts,
    src/core/contourFade.ts,
    index.html,
    vite.config.ts,
    src/boot.ts,
    src/main.ts,
    src/ui/loadingScreen.ts,
    src/ui/panel.ts,
  ]
tests:
  [
    tests/clock.test.ts,
    tests/contourFade.test.ts,
    tests/shimmer.test.ts,
    tests/goal.test.ts,
    tests/masonry.test.ts,
    tests/surveyGuide.test.ts,
    tests/trees.test.ts,
    tests/flowers.test.ts,
    tests/paperCutouts.test.ts,
    tests/reachWash.test.ts,
    tests/panel.test.ts,
    tests/fingerprint.test.ts,
    tests/brushwork.test.ts,
    tests/cloudShade.test.ts,
    tests/liveColours.test.ts,
    tests/loadingScreen.test.ts,
    tests/treeKinds.test.ts,
    tests/world.test.ts,
    e2e/loading.spec.ts,
    e2e/sandbox.spec.ts,
  ]
---

# Look and feel

## Goal

A Picturesque, painterly 1700s canal-age world: the land looks like an English river landscape in
oils, after Constable, with ink on parchment for the surveyor's marks, and contour lines that
teach the land's shape without words. The player should want to stop and look at the view, and see
their canal become part of the picture.

## Behaviour

### The Picturesque landscape

The natural world is painted after the four Constable paintings in `docs/reference-art/` (its
README says what each is for). It is the same land, with the same things in the same places: only
how it looks changes.

- **What it covers:** the ground (grass, bare soil, dug earth, the worn path and its scar),
  trees, wildflowers, grass tufts, water, the sky, and the light and haze over them.
- **What it leaves alone:** everything drawn on paper or in ink. The survey line, wash, stakes, tags
  and reach; the paper trees, flowers, bridges and path strips; the undo scrap; the contour ink; and
  the gilt and wax marks keep their own art style, colours and shapes exactly as they are. (Keeping
  contour ink off level ground, below, changes where it is drawn, not its colour, strength or
  width.) Man-made
  things (buildings, lock, stonework, bridges, people) keep their models and their own colours too,
  and the boat is its own ([boat-and-completion](boat-and-completion.md)); they only stand in the new light, haze and cloud shade.
  - Paper flowers keep today's washes, even where the blooms themselves become more muted; a bloom
    keeps its hue, so its drawing still matches it.
  - Far-off paper softens into the haze, as it does today. Close to, where the player works, its
    colours are the same as before.
- **Palette:** earthy and restrained. Greens are olive, moss and sap green, never bright or minty,
  and break toward ochre in the light and umber in the shade. Earth is warm: ochre, raw sienna and
  umber. Strong colour is rare and small, as with the red waistcoat in _The Lock_: here, the
  wildflowers.
- **Light and shade:** Constable's palette in bright, warm daylight, nearest to the sunlit meadow in
  _Flatford Mill_. Warm light, cool shadow: sunlit grass is golden green, and shade is coloured and
  only moderately dark, so ink still reads in it.
- **Cloud shade:** broad, soft-edged patches of shade drift slowly across the whole map, all the
  same way and at one steady pace, with sunlit land between them. They fall on everything under
  them: land, trees, water and buildings. They are faint enough never to be taken for a slope, dug
  earth or water, slow enough not to draw the eye from the work. They do not fall on the survey's
  paper and ink. The contour ink, which is part of the ground, dims with it under a cloud as it does
  under a tree, and still reads. They are only a look: nothing in the game depends on them.
- **Broken colour:** no large area is one flat colour or a smooth gradient. Ground and foliage are
  made of dabs of neighbouring colours, like brushwork, at a size that reads from the default
  camera. The brushwork belongs to the land: it stays put as the camera moves, and never crawls,
  swims or flickers.
- **Trees:** full, irregular crowns built of leafy clumps, lit gold-green on the sunny side and dark
  on the other, with ragged edges rather than hard facets, on leaning, forking trunks of warm
  brown. There are three kinds: a broad, spreading **oak**, the commonest; a tall, narrow
  **poplar**; and a soft, silvery **willow**. No two neighbours look like copies. A tree stands
  where it always did, at the same height. The ground it stands on and the map seed decide its kind: willows and
  poplars mostly on the low valley ground, oaks on the slopes and hills. The village's trees are
  the same kinds. In the survey every kind turns into the same paper tree as today.
- **Wildflowers:** small touches of thick paint: red, white, yellow and a muted blue, set off by the
  duller ground.
- **Grass tufts:** strokes of the ground's own colours, some catching the light.
- **Distance:** far land grows paler, cooler and softer, as in the meadows behind _The Lock_.
- **Sky:** a big, soft sky of cream and grey cloud with blue between, painted rather than
  photographic, still, and brightest toward the sun. The clouds show when the player orbits down
  low; from the default camera, the land ends in a warm, hazy horizon. The camera does not change.
- **Water:** dark, brown-green and quiet, with soft light from the sky on it and small pale touches
  where it catches the sun. From the player's usual camera its own brown-green is what shows; the
  sky's light grows on it only as the player looks along it from low down. Still translucent and
  still easily told from the banks.
- **Readable first:** the new look never costs the player information. Slopes still read by eye, and
  the contour ink, survey line, stakes, wash and paper cut-outs stand out from the land at least as
  clearly as before. Dug earth, path, scar, grass and water stay easy to tell apart. Where the
  picture and the reading conflict, the reading wins.
- **Nothing else changes:** where things stand, how big they are to the works, what a line clears,
  timings, controls and sounds are all as before.

### The loading screen

- While the game loads, the player sees a plain parchment page with just the words "Loading..." in
  ink at its centre. It is still: no game name, progress bar, spinner or tips.
- It is the first thing the page draws, words included: it shows while the game itself is still
  downloading, and before the map is built. It covers the window at any size.
- It stays until the world is drawn behind it. Then "Loading..." gives way to the start menu on the
  same page, which waits for the player, and the page fades out softly once they start the game (see
  [opening](opening.md)). With `opening.play` off there is no menu, and it fades as soon as the world
  is drawn. The player never sees an empty or half-drawn world.
- Clicks, touches and keys made while it shows are ignored, and never reach the game later. The game
  can be played once the opening is over or, with `opening.play` off, as soon as the screen starts to
  fade.

- It shows once per page load. Regenerating the map from the tuning panel does not bring it back.

### The rest of the look

- **Light and air:** a fixed warm sun with soft shadows and light fog toward the horizon. The
  terrain receives shadows but does not cast them on itself (no dark patches on flat ground).
- **Terrain:** grass runs from a low-ground to a high-ground colour, broken up as painted ground
  (above), with soil on dug ground. There
  are no individual blades, except the grass tufts scattered over the open land (see
  [nature-and-clearing](nature-and-clearing.md)), which take their colour from the same gradient.
- **Contour ink:** faint ink contour lines drawn in the terrain shader from the original ground,
  so the trench does not clutter them. They fade in quickly on camera movement or
  action, hold for about 4 seconds of stillness, then fade out over about 2 seconds. Activity during
  the fade brings them back. They can be set always on. They are always lines: ground that is dead
  level is never filled with ink, even at a contour's own height.
- **Water:** a translucent, coloured ribbon (see [water-and-lock](water-and-lock.md)).
- **Survey marks:** ink on a parchment wash, stakes and paper tags, gilt for the dock, red wax for
  the seal (see [survey](survey.md)).
- **Goal:** a tall shimmering column of light, a glow and rising sparkles mark the dock. They use
  additive light that never writes depth, and the column brightens when the survey snaps on. Once
  the canal is joined, the column goes out and a warm glow and sparkles remain.
- **Hover shimmer:** a thin, faint additive shell over hovered objects, which never changes their
  own colour or material.
- **Materials:** stone, timber and iron for the lock, bridges, quay and walls; thatch and tile for
  roofs.
- Target a steady 60 fps on a typical laptop and on an iPhone 16 Pro.
- **Real time at any frame rate:** the game keeps real time even when frames are slow. A frame
  longer than 0.05 s runs several equal game steps of at most 0.05 s, so the water, boat and crew
  behave the same at 4 fps as at 60 fps. Time beyond half a second per frame (a hidden tab, a long
  stall) is dropped, so nothing jumps.

### Smooth on a phone

The game holds a steady 60 fps on an iPhone 16 Pro held upright, in Safari: smooth pans, pinches and twists, no
hitch while the crew works, and still smooth after ten minutes of play, when the phone is warm.
"Steady" means that at least 99 frames in 100 come within 20 ms of the one before. What makes it smooth there gives
laptops room to spare too. The look comes first, so savings are of two kinds:

- **Unseen savings** leave the picture as it is. The build makes these freely. "As it is" means that
  the same view, at the same moment, looks the same side by side at full size, and nothing new pops,
  flickers or crawls when the camera moves.
- **Visible savings** cost the picture something, however small, such as coarser shadow edges, a
  slightly less sharp picture on a high-density screen, or plainer trees and thinner grass far away.
  Each is a proposal, and stays out of the game until the owner approves it by name. Plainer trees
  or thinner grass go through the look-dev studio first (`docs/process/look-dev.md`).
  - It is proposed only if it is a **minor** loss with a **large** gain: at least 25% off the frame
    time of one of the measured views, on top of all the unseen savings. While the iPhone still
    misses a steady 60 fps, smaller savings may be proposed too, if together they would reach it.
  - An approved one applies on phones only, whichever way up: touch devices with a phone-sized
    screen. Laptops, touch laptops and tablets keep the full look.
  - The owner is shown the same views with and without it, and the time it saves. Each is judged on
    its own, so one can be approved and another refused.
- **If the iPhone still misses 60 fps** after every saving the owner is willing to approve, the build
  stops and shows them what was reached and what is left to trade. They accept it, or the spec is
  changed.
- **Never proposed:** a major loss. No kind of thing disappears; the painterly look, cloud shade,
  shadows and sky all stay; and nothing the player reads the land by (slopes, contour ink, survey
  marks, dug earth, water) gets harder to read.
- **Measured, not guessed:** the frame time is measured in the same six views each time, on the same
  map: the opening view, zoomed right in on the woods, zoomed right out, a survey in progress, the
  crew digging, and a full canal. It is measured before the work starts and after each saving, on the
  owner's iPhone 16 Pro and on their Mac, each as sharp as the game
  draws there. Two things are measured: how steadily frames arrive in play, and what one frame costs
  when it does not wait for the screen, since a phone at 60 fps shows nothing of the room to spare.
  Savings are judged on the second. For comparing pictures, everything that moves can be held still. The software
  renderer only checks that the picture is the same and that the QA playthrough still passes.

## Acceptance criteria

- [x] AC-1: Contours start hidden, fade in quickly on activity, hold, then fade out, and can be set
      always on. (check: `tests/contourFade.test.ts`)
- [x] AC-2: The terrain does not shadow itself. (check: `tests/world.test.ts` › "does not let the
      terrain cast shadows on itself…")
- [x] AC-3: The goal column glows additively, brightens on snap, and goes out once joined. (check:
      `tests/goal.test.ts`)
- [x] AC-4: Hover shimmer is faint, additive, and leaves the object alone. (check:
      `tests/shimmer.test.ts`)
- [x] AC-5: Survey marks use ink and paper colours, not signal colours. (check:
      `tests/surveyGuide.test.ts` › "uses ink and paper colours, not signal colours")
- [x] AC-6: Steady 60 fps on a mid-range laptop through a full run. (check: manual, using the FPS
      readout; accepted by the owner 2026-12-27. Measured on an M4 Pro only: 79 to 104 fps)
- [x] AC-7: Screenshots of a full run are saved as evidence. (check: `e2e/sandbox.spec.ts` ›
      "look-and-feel AC-7…", saved to `e2e/screenshots`)
- [x] AC-8: The game keeps real time at low frame rates, in steps of at most 0.05 s, and drops
      stalls longer than half a second. (check: `tests/clock.test.ts`)
- [x] AC-9: Each refreshed natural subject (ground, trees, wildflowers, grass tufts, water and sky)
      is approved by the owner on its studio contact sheet, compared with the reference art,
      before it goes into the game. The ground is shown flat and sloped, with soil and path;
      the trees as all three kinds; and the sheets under the game's own light, haze and cloud
      shade. (check: manual, `npm run studio:sheet`; approved by the owner 2026-12-27, sheets in
      `docs/studio`)
- [x] AC-10: The whole picture is approved by the owner in the game: the opening view, a survey in
      progress, a dug canal and a full canal. (check: manual, QA playthrough screenshots beside the
      reference art; approved by the owner 2026-12-27)
- [x] AC-11: No gameplay changes: seeds 1 to 12 play through exactly as before. (check:
      `npm run fingerprint`, compared with `cmp`: the same before and after PR #64, PR #65 and the
      2026-12-27 build)
- [x] AC-12: The parchment and ink art is unchanged: its drawings, colours and sizes are the same as
      before. (check: `tests/surveyGuide.test.ts`, `tests/paperCutouts.test.ts` and
      `tests/reachWash.test.ts` pass unchanged; the `tree-paper`, `flower-paper`, `reach-wash` and
      `path-reroute` studio sheets, and a QA survey screenshot, compared before and after, since
      the tests would not notice a tint from haze or light)
- [x] AC-13: Contour ink and survey ink stand out from the new grass, in sun and in shade, at least
      as strongly as they did from the old. (check: `tests/brushwork.test.ts` › "look-and-feel
      AC-13…"; QA screenshots `04-approve` and `10-cancel-path-survey`)
- [x] AC-14: The brushwork is fixed to the land: it does not move, crawl or flicker as the camera
      orbits, pans and zooms. (check: manual, in the game; approved by the owner 2026-12-27)
- [x] AC-15: Changing any natural colour in the tuning panel recolours everything that uses it at
      once, grass tufts included. (check: `tests/liveColours.test.ts`; flower stems in
      `tests/flowers.test.ts` › "look-and-feel AC-15…")
- [x] AC-16: The new look keeps the 60 fps of AC-6, and the QA playthrough still passes on its
      software renderer with no time limit raised. (check: manual, FPS readout, accepted
      as for AC-6; `QA_STRICT=1 npm run qa:play`)
- [x] AC-17: Cloud shade drifts steadily across the land at `look.cloudSpeed`, stops where it is at
      0, and is gone with `look.cloudShade` at 0. (check: `tests/cloudShade.test.ts` ›
      "look-and-feel AC-17…")
- [x] AC-18: Oaks, poplars and willows all stand on every tested seed, oaks the most, and willows
      and poplars stand on lower ground on average than oaks; a tree's kind is the same each time
      for a seed, and undo regrows the same kind. (check: `tests/treeKinds.test.ts`)
- [x] AC-19: The loading screen, words included, shows before any of the game has run, and covers
      the window. In the built file it comes before the game's code, so it shows during a slow
      download. (check: `e2e/loading.spec.ts` › "look-and-feel AC-19…", on the built file with the
      download stalled before the game's code; screenshots `10-loading-*.png` in `e2e/screenshots`)
- [x] AC-20: The loading screen starts to fade only once the world has been drawn (and, with the
      opening on, the game started from its menu: opening AC-1), and is gone
      afterwards, leaving nothing over the game. (check: `e2e/loading.spec.ts` › "look-and-feel
      AC-20…")
- [x] AC-21: Clicks and keys made during loading do nothing, then or later. The game takes input once the opening is over (opening AC-8, AC-9) or, with
      `opening.play` off, as soon as the loading screen starts to fade.
      (check: `e2e/loading.spec.ts` › "look-and-feel AC-21…" and `tests/loadingScreen.test.ts`)
- [x] AC-22: Level ground at a contour's height carries no contour ink, at any `contours.interval`,
      and contours on sloping ground still show. (check: `e2e/sandbox.spec.ts` ›
      "look-and-feel AC-22…"; QA screenshots)
- [x] AC-23: From the default camera, full-canal water is greener than it is blue, and stays easy to
      tell from grass, soil and path. The owner approves its studio sheet and the full canal in the
      game. (check: `tests/waterMesh.test.ts` › "look-and-feel AC-23…"; the sheet from
      `STUDIO=water npm run studio:sheet`, saved in `docs/studio`, and a full canal in the game,
      both approved by the owner 2026-12-27)
- [x] AC-24: The frame time of the six views in "Smooth on a phone" is measured the same way each
      time, by one command on the Mac and by opening one page on the phone, and each shows, for
      every view, the share of frames on time, and the typical and slowest cost of a frame that does
      not wait for the screen. (check: `tests/tooling/bench.test.ts` and `tests/benchParts.test.ts`;
      manual, `npm run bench` on the Mac and `npm run bench -- phone` on the iPhone, both run by the
      owner)
- [x] AC-25: With only the unseen savings in, no view takes more frame time than before the work,
      beyond the 10% that two runs can differ by, and the owner accepts the gain as enough. (check:
      manual, the AC-24 measurements before and after on both devices, figures under "Measured";
      accepted by the owner 2026-12-31, with the opening view's slowest frame on the Mac, which went
      up)
- [x] AC-26: The unseen savings leave the picture as it was: the six views, held at the same moment,
      look the same before and after. Only thin edges may differ, too little to see side by side.
      (check: screenshots before and after compared by image difference on the software renderer,
      `npm run bench -- stills` and `compare`: identical but for a few pixels of scattered digging
      dust; the owner played the final build and found it all clear, 2026-12-31)
- [x] AC-27: Nothing new pops, flickers or crawls as the camera orbits, pans and zooms. (check:
      manual, in the game, by the owner, on the iPhone, 2026-12-31)
- [x] AC-28: Every visible saving in the game was approved by the owner by name, from views with and
      without it and the time it saves, and is listed under Decisions; none that was refused is in
      the game. (check: manual, Decisions: none was needed, so none is in the game)
- [x] AC-29: Each approved visible saving is on by default on a phone and off on a laptop, and has a
      setting that gives back the full look, live, without regenerating the map. On the phone, where
      the tuning panel does not open, the measuring page can switch each one. **Reset** goes back to
      the device's own defaults. (check: a unit test for each; there are none to test)
- [x] AC-30: The savings change no gameplay: seeds 1 to 12 play through exactly as before. (check:
      `npm run fingerprint` before and after, compared with `cmp`: identical)
- [x] AC-31: On an iPhone 16 Pro held upright, in Safari, each of the six views holds a steady 60
      fps, and still does after ten minutes of play, or the owner accepts the figures reached.
      (check: manual, the AC-24 page on the owner's phone, cool and then warm, figures under
      "Measured"; the owner accepted the final build after playing it on the iPhone, 2026-12-31,
      without a last measured run, cool or warm)

## Measured

The six views before the work (`408fdad`) and at the last build measured (`57fad75`). Times are what
one frame costs without waiting for the screen: typical / slowest, in ms. "On time" is the share of
frames within 20 ms of the one before.

| View            | iPhone before | iPhone after | On time before | On time after | Mac before | Mac after |
| --------------- | ------------- | ------------ | -------------- | ------------- | ---------- | --------- |
| Opening         | 14.2 / 18     | 10.9 / 16    | 96.6%          | 99.3%         | 4.5 / 5.8  | 3.9 / 8.6 |
| Woods, right in | 12.6 / 16     | 9.2 / 13     | 86.3%          | 99.8%         | 3.7 / 4.8  | 3.1 / 4.0 |
| Right out       | 22.9 / 27     | 13.1 / 18    | 0%             | 36.1%         | 4.6 / 5.6  | 3.6 / 5.8 |
| Survey          | 19.8 / 23     | 15.6 / 18    | 0%             | 97.6%         | 4.5 / 5.9  | 3.9 / 4.8 |
| Crew digging    | 44.7 / 445    | 19.1 / 66    | 32.1%          | 69.6%         | 6.3 / 31.2 | 4.5 / 9.8 |
| Full canal      | 15.3 / 19     | 14.2 / 19    | 91%            | 98.8%         | 5.0 / 6.1  | 4.3 / 5.7 |

- The iPhone 16 Pro was cool. Right out had 98.1% of its frames on time at `2cf4f68`, two commits
  earlier, and nothing that view draws changed in between; the 36.1% was not explained or measured
  again.
- The final build (`973059c`) does less work again while the crew digs. It was played on the iPhone,
  not measured there. The ten-minute warm run was not made.
- A short pause can remain in the frame that plans the path over a new bridge.

## Tuning

`look.sunAzimuth`, `sunElevation`, `fogDensity`, `shadowSoftness`, `grassLow`, `grassHigh`,
`soil`, `waterColor`, `waterOpacity`, `pathColor` (the village path's worn earth);
`contours.interval` (1), `opacity`, `fadeIn`, `hold`, `fadeOut`, `alwaysOn`; `map.wireframe`,
`showFps`.

The Picturesque look, in the `look` group. Starting values are found in the studio, from the
paintings:

- The existing colours (`grassLow`, `grassHigh`, `soil`, `waterColor`, `pathColor`) and
  `waterOpacity`, `fogDensity` get new defaults.
- New: the foliage's light and dark colours, the bark, the sky's blue, cloud and horizon colours,
  the shadow tint, and the strength and size of the brushwork. Strength 0 gives plain colour.
- New, for the cloud shade: `cloudShade` (how dark; 0 is off), `cloudSize` (how broad the patches
  are) and `cloudSpeed` (how fast they drift; 0 holds them still).
- New, for the water: `waterSky`, how strongly the sky shows on it, 0 to 1 (0.8). 0 leaves
  only the water's own colour.

All are read when used, never copied into the map, so changing one live recolours the whole world at
once and nothing about the map is regenerated. The path round the village green follows `pathColor`
like the rest of the path.

The loading screen adds one: `look.loadingFade` (0.6 s), how long it takes to fade. It is read when
the fade starts, so a change shows at the next page load; nothing in the world depends on it. At 0
the screen goes at once, with no fade.

Unseen savings add no settings. Each approved visible saving has one, with a value that gives
back the full look: a new one in the `look` group, or the existing one where there is one, as for how
far the grass reaches (in the `nature` group). Its default is the lighter value on a phone and the
full look elsewhere. It is read when used, so changing it live redraws everything it
touches at once, and nothing about the map is regenerated.

Settings already saved in a browser win over the new defaults, as they always do, so anyone who has
used the tuning panel sees the old colours until they press **Reset**.

## Out of scope

- Advanced water shaders (original spec §13); weather; day and night.
- Any gameplay change, and any change to where natural things grow or how many there are.
- The parchment and ink art: the survey, the paper cut-outs, the undo scrap and the contour ink.
- New kinds of natural thing (bushes, reeds, fallen logs, animals), however often Constable
  painted them.
- Restyling or recolouring man-made things; a later spec can.
- Swaying trees and grass, and any wind that varies or follows the land: they wait for the breeze
  system ([nature-and-clearing](nature-and-clearing.md)). The cloud shade is a simple steady drift,
  not a part of it.
- True reflections of trees and buildings in the water.
- A filter over the whole screen, such as canvas grain or an oil-paint effect: it would paint over
  the parchment too.
- Loading progress, and making the game load faster. The start menu belongs to [opening](opening.md).
- A message when the game cannot start, such as in a browser without WebGL: the loading screen
  simply stays.
- Quality presets, a graphics menu for players, and quality that changes by itself with the frame
  rate.
- The rest of fitting a phone: layout and the tuning panel on touch.
- Other phones, tablets, and the iPhone held sideways: they gain from this, but are not measured.
- A cap on the frame rate: fast screens keep their full smoothness.
- Failing a pull request over its frame rate: the software renderer can't judge one.

## Decisions

- 2026-12-23: Requested. The natural colours and natural 3D things are refreshed in a Picturesque,
  painterly style after the Constable paintings in `docs/reference-art/`. It is visual only, and
  the parchment planning art keeps its own style.
- 2026-12-23: Nature only: man-made things keep their models and colours.
- 2026-12-23: Trees come in a few kinds, oak, poplar and willow. The survey's one paper tree stands
  for them all, so a poplar turns into a round-crowned drawing; accepted, as the parchment art is
  not to change.
- 2026-12-23: Constable's palette in sunnier daylight, not his full tonal depth, to stay relaxed
  and keep the ink readable.
- 2026-12-23: Requested. A basic cloud mechanism drifts shade slowly across the map, with no
  breeze system behind it.
- 2026-12-23: The painted sky stays still while the shade drifts.
- 2026-12-23: The ground decides a tree's kind: willows and poplars low, oaks on slopes and hills.
- 2026-12-23: After the code audit: the sky is painted though the default camera shows only its
  horizon; the clouds reward looking low, and the camera stays as it is.
- 2026-12-23: After the code audit: paper flowers keep today's colours rather than following the
  blooms, since the parchment art is not to change.
- 2026-12-23: After the code audit: the software renderer already runs at only 8 to 10 fps, so the
  check there is that the QA playthrough still passes, not a frame rate.
- 2026-12-27: Requested. A basic loading screen covers the load, so the player never sees a blank
  screen.
- 2026-12-27: It says only "Loading...", not the game's name.
- 2026-12-27: It fades softly as soon as the world is drawn, with no minimum time.
- 2026-12-27: After the code audit: clicks and keys made during loading are ignored, not saved up for
  when the game is ready.
- 2026-12-27: The owner approved the finished look and accepted its speed. No frame rate was
  recorded on a mid-range laptop.
- 2026-12-27: Requested. Contour ink no longer fills dead-level ground. It had darkened the pads
  round the lock, dock and village, which lie exactly at a contour's height.
- 2026-12-27: Requested. The water reads brown-green from the usual camera. The sky's reflection had
  turned it blue-grey.
- 2026-12-27: The owner chose the stronger of two sky reflections (`look.waterSky` 0.8 over 0.5):
  brown-green from above, with clear sky on it from low down.
- 2026-12-30: Requested. Drawing the game is made faster with no major loss to the look. A minor
  loss that brings a large gain needs the owner's approval, one by one.
- 2026-12-30: The aim is general headroom, so the game runs well on weaker laptops than the owner's;
  no one moment is known to be slow.
- 2026-12-30: No fixed target: as much as possible. The figures before and after are recorded and
  the owner judges when it is enough.
- 2026-12-30: A minor loss is put to the owner only if it takes at least 25% off the frame time of
  one of the six views.
- 2026-12-30: After the code audit: softening the shadows saves nothing, so the shadow proposal is
  coarser edges instead; and frame times are taken at the owner's own screen's pixel density, since
  a less sharp picture saves nothing on an ordinary screen.
- 2026-12-30: No frame rate cap on screens faster than 60 Hz.
- 2026-12-30: The owner set a target: a steady 60 fps on an iPhone 16 Pro. It replaces "no fixed
  target" above, and the game is no longer desktop only.
- 2026-12-30: Approved visible savings apply on phones only.
- 2026-12-30: Below 60 fps on the iPhone, savings under 25% may be proposed if together they would
  reach it; each is still approved by name.
- 2026-12-30: If the iPhone still misses 60 fps, the owner decides on the figures.
- 2026-12-30: After the code audit: a phone draws all that a laptop does today, and Safari's 60 Hz
  pace hides any saving once it is reached, so a frame's cost is measured apart from its pace.
- 2026-12-30: The iPhone is measured in portrait only. Sideways still works, with no promise.
- 2026-12-30: iPads do not count as phones: they keep the full look.
- 2026-12-31: The owner played the final build on the iPhone, found it much smoother with no
  performance concerns, and accepted it (AC-25, AC-31). No visible saving was proposed.
- 2026-12-31: AC-24 no longer asks for two runs in a row that agree within 10%: the owner was happy
  with the result without it.
- 2027-01-02: The loading screen becomes the start menu once the world is drawn, and the game takes
  input once the opening is over ([opening](opening.md)). The measured "opening view" stays the
  gameplay view, so old and new figures can be compared.

## Open questions

- The original spec shows contours only from level 2 and makes their interval and opacity level
  data. Does that come back when levels do?
- Which browsers and laptops define the 60 fps target?
