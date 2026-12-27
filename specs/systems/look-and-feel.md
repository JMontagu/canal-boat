---
id: look-and-feel
title: Look and feel
status: adopted
owner:
updated: 2026-12-27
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
    src/core/outerLand.ts,
    src/view/outerWoods.ts,
    src/view/outerHills.ts,
    src/studio/outerScene.ts,
    src/core/outerGround.ts,
    src/view/outerLand.ts,
    src/core/outerCanals.ts,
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
    tests/outerLand.test.ts,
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

- **What it covers:** the ground (grass, bare soil, dug earth, spoil, the worn path and its scar),
  trees, wildflowers, grass tufts, water, the sky, and the light and haze over them.
- **What it leaves alone:** everything drawn on paper or in ink. The survey line, wash, stakes, tags
  and reach; the paper trees, flowers, bridges and path strips; the undo scrap; the contour ink; and
  the gilt and wax marks keep their own art style, colours and shapes exactly as they are. (Keeping
  contour ink off level ground, below, changes where it is drawn, not its colour, strength or
  width.) Man-made
  things (buildings, lock, stonework, bridges, boat, people) keep their models and their own
  colours too; they only stand in the new light, haze and cloud shade.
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
- It stays until the world is drawn behind it, then fades out softly to show the opening view. The
  player never sees an empty or half-drawn world. It is never held up for show: a fast load shows
  it only briefly.
- Clicks, touches and keys made while it shows are ignored, and never reach the game later. The game
  can be played as soon as the screen starts to fade.
- The opening controls hint (see [camera-and-controls](camera-and-controls.md)) starts its time
  when the screen starts to fade, so loading uses up none of it.
- It shows once per page load. Regenerating the map from the tuning panel does not bring it back.

### The rest of the look

- **Light and air:** a fixed warm sun with soft shadows and light fog toward the horizon. The
  terrain receives shadows but does not cast them on itself (no dark patches on flat ground).
- **Terrain:** grass runs from a low-ground to a high-ground colour, broken up as painted ground
  (above), with soil on dug ground. There
  are no individual blades, except the grass tufts scattered over the open land (see
  [nature-and-clearing](nature-and-clearing.md)), which take their colour from the same gradient.
- **Contour ink:** faint ink contour lines drawn in the terrain shader from the original ground,
  so the trench and spoil piles do not clutter them. They fade in quickly on camera movement or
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
- Desktop only. Target a steady 60 fps on a typical laptop.
- **Real time at any frame rate:** the game keeps real time even when frames are slow. A frame
  longer than 0.05 s runs several equal game steps of at most 0.05 s, so the water, boat and crew
  behave the same at 4 fps as at 60 fps. Time beyond half a second per frame (a hidden tab, a long
  stall) is dropped, so nothing jumps.

### The land beyond the map

The map is a piece of a wider country. Past its edges the land runs on to the horizon in the same
painted look, so the map reads as part of a real valley and not as a model on a plinth.

- **Shape:** the land past each edge carries on the map's own heights: the land carries on the map's
  own slope, and the valley floor runs on level. The join at the edge has no step, drop
  or visible seam.
- **Edge features:** the village path, stone banks, grass tufts and contour ink carry on past the
  edge as plain land, fading out, so no line marks where the map ends. The join is to the map's
  original ground, as made. The crew never digs within `look.edgeMargin` of the edge (see
  [digging](digging.md)), so digging does not reach the join. Steep ground at the edge is not
  designed for, and the join there may show a step.
- **Low at the edge:** where the map's slope would climb past the ground height at the edge, the land
  past the edge is held at that height, so it never rises into the camera. Hills belong to the painted layers, not to the ground.
- **Three parts, by distance:** the land is built in three parts, each cheaper than the last. Near
  the map, out to `look.outerRadius` (about 250 units), it is real ground: a coarse grid of the
  map's own heights, painted with the same brushwork and colour. Beyond that, out to
  `look.outerHorizon` (400 units), it is a few painted layers of hill and tree-line, each a flat
  card set one behind another, with haze between them. Beyond the last layer the sky takes over.
- **Detail falls with distance:** the ground grows broader and paler under the haze as it runs out,
  so no detail is wasted on land the player cannot reach.
- **Woods and hills:** in the near ground past the edges, woods of oak, poplar and willow stand as
  clumps on the open land. Beyond it, the painted layers carry the hills and the far tree-line as
  soft blue-green shapes. On a typical map there are about 60 clumps and 6 hills. They are placed
  from the map's seed, so each map has its own country. Between the clumps the land is open field.
- **Simple at a distance:** a clump is a few tree forms in one simple drawing, with no shadows. A
  painted layer is one flat card with no brushwork, which fades into the haze behind the layer in
  front of it. The layers keep the far land cheap, so it has no grid at all.
- **Light and shade:** the land beyond the map has the same sun, haze and cloud shade as the map.
  The cloud shade drifts over it too.
- **Nothing there is playable:** no land beyond the map can be picked, dug, surveyed or cleared.
- **Canals carry on:** the feeder canal runs on past the map's edge as painted water, at the lock
  level and width, and fades into the haze. The outflow canal runs on as a dry channel until the
  canal is joined, and then holds painted water. The water is visual only: nothing beyond the map
  can be sailed, dug or filled.
- **Built once:** the land beyond the map is made when the map is, and is not rebuilt on a frame
  unless one of its settings changes. It has no per-frame work, and the trees beyond the map are one
  simple clump drawn in one batch, not the map's full trees.
- **New look, through the studio:** the woods and hills are a new look for natural things. They go
  through the look-dev studio first (`docs/process/look-dev.md`), and the owner approves their sheet
  before they go into the world. The count is about 60 clumps and 6 hills; the woods stand from
  150 to 250 units from the map's centre, and the painted layers run out to 400 units, where the sky
  dome begins and the fog has all but hidden the land. The look-dev studio needs a panorama subject
  for this, since its cameras are built for the map's close view.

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
      before it goes into the game. The ground is shown flat and sloped, with soil, spoil and path;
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
- [x] AC-20: The loading screen starts to fade only once the world has been drawn, and is gone
      afterwards, leaving nothing over the game. (check: `e2e/loading.spec.ts` › "look-and-feel
      AC-20…")
- [x] AC-21: Clicks and keys made during loading do nothing, then or later. The game takes input as
      soon as the loading screen starts to fade, and the opening hint gets its full time from then.
      (check: `e2e/loading.spec.ts` › "look-and-feel AC-21…" and `tests/loadingScreen.test.ts`)
- [x] AC-22: Level ground at a contour's height carries no contour ink, at any `contours.interval`,
      and contours on sloping ground still show. (check: `e2e/sandbox.spec.ts` ›
      "look-and-feel AC-22…"; QA screenshots)
- [x] AC-23: From the default camera, full-canal water is greener than it is blue, and stays easy to
      tell from grass, soil and path. The owner approves its studio sheet and the full canal in the
      game. (check: `tests/waterMesh.test.ts` › "look-and-feel AC-23…"; the sheet from
      `STUDIO=water npm run studio:sheet`, saved in `docs/studio`, and a full canal in the game,
      both approved by the owner 2026-12-27)
- [ ] AC-24: Past each edge of the map, the land runs on to the horizon: from the default camera, no
      edge, drop or gap of sky shows where the map ends. (check: manual, QA playthrough screenshots
      at the default camera, approved by the owner)
- [x] AC-25: The land beyond the map meets the map's ground at its edge with no step: its height
      there equals the map's original ground height at that point. (check: `tests/outerLand.test.ts` › "meets the
      map's ground at its edge")
- [x] AC-26: Nothing beyond the map can be picked, dug, surveyed or cleared, and seeds 1 to 12 play
      through exactly as before. (check: `tests/outerLand.test.ts` › "is not picked"; `npm run
fingerprint`, compared with `cmp`)
- [x] AC-27: The land beyond the map costs a fixed amount per frame: at most 200 000 triangles and
      12 draw calls for all of it, on any map. (check: `tests/outerLand.test.ts` › "stays within its
      triangle and draw-call budget")
- [x] AC-28: The land beyond the map is built once when the map is, and does no work on a frame
      unless a setting changes. (check: `tests/outerLand.test.ts` › "builds once and does no work per
      frame")
- [x] AC-29: Changing a `look.outer*` setting live re-syncs the land beyond the map without
      regenerating the map. (check: `tests/outerLand.test.ts` › "a changed setting re-syncs without a
      new map")
- [x] AC-30: On seeds 1 to 12, the woods and hills stand beyond the map's edges and not on the map,
      and all the land beyond the map is within `look.outerHorizon` of the map's centre. (check:
      `tests/outerLand.test.ts` › "places woods and hills beyond the map on seeds 1 to 12")
- [x] AC-31: The woods, hills and land beyond the map are approved by the owner on their studio sheet,
      compared with the reference art, before they go into the game. (check: manual,
      `npm run studio:sheet`; sheet approved by the owner and saved in `docs/studio`)
- [x] AC-32: Cloud shade drifts over the land beyond the map at the same speed and direction as over
      the map, and never over the paper and ink. (check: `tests/cloudShade.test.ts` › "look-and-feel
      AC-32…")
- [ ] AC-33: The whole picture from the default camera, with the land beyond the map, is approved by
      the owner in the game, as AC-10 was. (check: manual, QA playthrough screenshots beside the
      reference art)
- [ ] AC-34: The QA playthrough passes on its software renderer with no time limit raised, and the
      60 fps of AC-6 is kept. (check: `QA_STRICT=1 npm run qa:play`; manual, FPS readout, as for AC-6)
- [ ] AC-35: The feeder canal runs on past the map's edge as painted water at the lock level; the
      outflow canal runs on dry until the canal is joined, then holds water; and nothing beyond the
      map can be sailed, dug or filled. (check: `tests/outerLand.test.ts`
      › "carries the canals on as painted water"; manual, QA playthrough screenshot at the edge)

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

The land beyond the map adds, in the `look` group: `look.outerRadius` (250, where the ground grid
ends, from the map's centre), `look.outerHorizon` (400, where the last painted layer ends),
`look.outerLayers` (3, how many painted layers), `look.outerWoods` (60 clumps), `look.outerHills` (6)
and `look.outerDetail` (2, the grid's spacing past the edge, in units; the map's own is 0.5). Past
`look.outerWoodsFrom` (150) from the centre the grid is twice as coarse. `look.outerTreeScale` (1.8)
sets how tall the woods stand, and `look.outerFall` (60) how far the land sinks to the valley floor. They are read when the land is built. A change
to any of them rebuilds only the land beyond the map, from the map's seed; the map is not
regenerated and nothing beyond it is stored in the map or the undo history. Its colours follow the
other natural colours and are read when used. `look.edgeMargin` (3 units) is the strip at each map
edge the works never reach (see [digging](digging.md)).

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
- Loading progress, a start button or menu, and making the game load faster.
- A message when the game cannot start, such as in a browser without WebGL: the loading screen
  simply stays.
- Locks, boats, and anything to sail or dig in the water beyond the map.
- Villages, roads, buildings, people and animals beyond the map.
- Letting the camera go further out: its limits are unchanged.
- Any natural thing beyond the map other than woods and hills (no hedges, crops, reeds or
  fields with rows).
- Day and night, weather, and any sun or moon in the sky.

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
- 2026-12-27: Requested. The map reads as part of a wider physical location: the land runs on past
  its edges to the horizon, in the same painted look.
- 2026-12-27: Visual only. The land beyond the map is not playable and changes nothing about the
  map, its seed or its undo history.
- 2026-12-27: The feeder and outflow canals carry on past the map's edges as painted water, visual
  only.
- 2026-12-27: Distant land holds woods and hills only: no villages, spires or field patterns.
- 2026-12-27: The camera is unchanged. The land beyond the map shows at the default camera and when
  the player orbits low.
- 2026-12-27: The village path, stone banks, grass tufts and contour ink carry on past the edge as
  plain land.
- 2026-12-27: The outflow canal is a dry channel past the edge until the canal is joined, as in the
  game. The feeder canal is painted water.
- 2026-12-27: Reach: real ground to about 250 units, then painted layers to 400 units, where the fog
  and sky dome already hide the land.
- 2026-12-27: Where the map's slope would climb past the ground height at the edge, the land past the
  edge is held at that height, so it never rises into the camera.
- 2026-12-27: After the code audit: the opening camera sits beyond the edge, and the default view
  shows no horizon. The land beyond the map is seen close to, so its look matters from the start.
- 2026-12-27: After the code audit: the land beyond the map joins the map's original ground. The
  owner chose a no-dig margin at the edge, as narrow as the join needs, so digging never reaches
  the join ([digging](digging.md)). Steep ground at the edge is not designed for.

- 2026-12-27: Built in stages. The woods and hills went through the studio first, and the owner
  approved their sheet (`docs/studio/outer-land.jpg`). Then the ground beyond the map, its edge join,
  and the land's rules (AC-25 to AC-30) went into the game.
- 2026-12-27: The land beyond the map sinks smoothly to the valley floor (the map's lowest ground)
  over `look.outerFall`, rather than carrying on the map's slope. A fall that followed the slope left
  creases where it met the floor. It still joins the map's ground at the edge with no step, and it
  never rises above the edge.
- 2026-12-27: The ground beyond the map is built on the map's edge lines, and the cells beside each
  edge are stitched to the map's own points along it, so the join is exact at every point.
- 2026-12-27: The canals run on past the edge as a channel cut into the land, which ramps in from
  the edge so the join stays exact. The feeder carries water. The outflow is the same dry channel until
  it is joined to the dock, and only then does its water show. The water is flat painted colour.
- 2026-12-27: The painted hills take the cloud shade, as the rest of the land does.
- 2026-12-27: Not yet built, and still open under this spec: the path, banks, tufts and contours
  carrying past the edge, and the no-dig margin at the edge (`look.edgeMargin`). The strict QA
  playthrough passes (AC-34's first check); its frame rate is still to be read on a laptop.

## Open questions

- The original spec shows contours only from level 2 and makes their interval and opacity level
  data. Does that come back when levels do?
- Which browsers and laptops define the 60 fps target?
