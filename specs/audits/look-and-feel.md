# Audit findings: look-and-feel

- Spec: specs/systems/look-and-feel.md
- Date: 2026-12-30
- Commit: 1745e64a48db2ed66b8079190b90ef3ec19110d4

Scope: only the moving-water change (uncommitted in the working tree at this commit): "Moving water"
under The Picturesque landscape, AC-24 to AC-29, the `look.waterRipple`, `look.waterRippleSize` and
`look.waterRippleSpeed` tuning, the wake/current line in Out of scope, the 2026-12-30 decisions, and
the pointer line in `specs/systems/water-and-lock.md`. The rest of the spec was not audited.

## Verdicts

1. **All water shares one material / shading path: holds, with a catch.** Lock quad, feeder, exit
   strip, dug ribbon (which includes the outflow once connected) and end cap all use
   `CanalWater.material` (`src/view/waterMesh.ts:138,181,202,218,236,403`), and the shader has map
   position `vWorld` (`:21`). A ripple placed by `vWorld.xz` runs across all of them. But part of
   today's shading is placed by each mesh's own `uv`, not by map position (see Conflicts), and some
   meshes overlap.
2. **The water is really still today: wrong.** `uTime` already drifts a noise layer,
   `softNoise(vWorld.xz * 0.06 + 0.4 + uTime * 0.0015)` (`waterMesh.ts:64`). Cloud shade also moves
   over it (`:80`).
3. **Pale sun touches are there to modulate and visible from the default camera: wrong.** The only
   sun touch is `glint` (`waterMesh.ts:72-73,79`), multiplied by `max(dot(toSky, uSunDir), 0)^3`.
   With the default camera (polar 1.0, azimuth 0.9, `src/view/cameraRig.ts:14-16`) and sun (azimuth
   40, elevation 38, `src/core/config.ts:254-255`) that dot is about -0.32, so the glint is zero. It
   stays zero across the screen at that heading (it needs the camera turned more than about 60
   degrees from 40 degrees in azimuth, and is strongest looking toward the sun, camera azimuth near
   220 degrees).
4. **Ripples need no moving vertices or edges: holds.** A fragment-shader change suffices.
   `tests/pound.test.ts:66-90` reads `surfaceY`; water-and-lock AC-5 (`tests/waterMesh.test.ts`)
   reads positions. Neither sees shading.
5. **Strength 0 looks as today, and AC-23's test extends to AC-27: holds, with a catch.** A term
   scaled by the strength vanishes at 0. "As it was before" includes today's slow drift unless the
   spec says otherwise (verdict 2). The AC-23 test (`tests/waterMesh.test.ts:306-340`) cannot run
   the shader: it repeats the mid-canal colour sum in TypeScript from the exported `WATER_SKY`, with
   all noise at 0 and no glint, opacity, bed or tone mapping. For AC-27, export the ripple's
   strength constants and evaluate the sum at both extremes.
6. **A live change reaches the water at once: holds.** `applyWater` runs every frame before the
   closed-weir early return (`waterMesh.ts:242-253`), through `world.update` (`src/main.ts:534`).
7. **A studio `water` subject shows motion, and a video can be made: holds for motion, unclear for
   the video.** See Look-dev.
8. **Steady animation time, running while idle: holds.** `Frame.dt` and `Frame.time` advance every
   frame (`src/main.ts:513-514,534`; `src/view/view.ts:5-8`). The precedent is cloud shade, which
   integrates `dt` into an offset (`src/view/cloudShade.ts:28-35`, driven by `paintedLight`,
   `src/view/sunlit.ts:89-95`). Use that, not `time * speed`, which would jump on a speed change.

## Stages

1. **Studio look-dev** (toward AC-24 to AC-28): finished. The owner approved the sheet and video on
   2026-12-30, at the starting values. `src/view/waterRipple.ts` holds the pattern (tests: `tests/waterRipple.test.ts`), the
   water shader reads it, and `WATER_RIPPLE` in `waterMesh.ts` holds its strengths. The three
   `look.waterRipple*` settings and panel rows exist (0.6, 1.6, 0.3) but the game never calls
   `waterRipple.update`, so it shows no ripples yet and the sliders do nothing in game. The pale
   sun touches are already placed by map position, at their old broad size. The approved sheet is
   `docs/studio/water.jpg`. The sheet at `waterRipple=0` matched the one of 2026-12-27.
2. **Into the game** (AC-24 to AC-29): not started. `CanalWater.update` calls
   `waterRipple.update(dt, cfg.look)`; drop `uTime` and the drift it feeds (keep the `slow` layer
   frozen at its offset, so strength 0 keeps today's colours), with `applyWater`'s `time`, and the
   `rippling` switch of `fullWater` (`src/studio/land.ts`); add the AC-26 and AC-27 tests; fix the
   feeder's "ripples flow toward the lock" comment; changelog; QA, FPS and fingerprint; then delete
   this file.

Studio: `STUDIO=water STUDIO_VIDEO=game-default,game-closest npm run studio:sheet` also writes
videos to `studio-out/`; `STUDIO_QUERY=waterRipple=0` (or `&waterRipple=` in the address) tries
settings out. In a cloud container, set `PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium`.

## Conflicts

- **The boat already bobs.** `BoatModel.place` bobs it by 0.03 and rolls and pitches it by
  `sin(time)` (`src/view/structures.ts:97-98,146-151`, called every frame from
  `src/view/world.ts:326-349`), moored or not. `specs/game-spec-v0.1.md:174` asks for it. The new
  text says "the boat does not bob". Either the spec means "the ripples add no bob to the boat", or
  this is a removal that needs a decision (and passengers stand on the deck, `world.ts:352-398`).
- **The water already moves a little** (`waterMesh.ts:64-78`). The `slow` layer drifts in one fixed
  diagonal direction (toward -x, -z) at 0.025 units/s (under 1 px/s at the default view), and feeds
  the surface normal x, the sky's share (`1.0 + 0.7 * slow`) and the brightness
  (`1.0 + 0.25 * slow`, about +-5%). It repeats every 16.7 units (one brush tile), and `broad`
  every 48. So today: a single direction (spec: none), a repeat (spec: none the player can pick
  out), and motion that `waterRipple` 0 and `waterRippleSpeed` 0 would not stop unless this layer is
  brought under them or frozen. The comment at `:45-48` says "all but motionless".
- **Sun touches are not placed by map position.** `glint` reads `vUv` (`waterMesh.ts:72`): `uv.y`
  is distance along each mesh, restarting at the map edge on the feeder (`:394-395`) and at the
  first dug sample on the ribbon (`:289-293`), and 0..1 on the lock and exit quads (`:213,231`). So
  the touches already jump at joins, and cannot "come and go with" a map-placed pattern without
  moving them to `vWorld`, which changes where today's touches sit. The `bank` and `edge` darkening
  (`:67,81`) also use `uv.x`, which on the cap is 0.5 at the centre and 0 at the rim (`:435,442`).
- **Overlapping transparent meshes:** the exit strip runs to 3.35 past the lock centre while the
  dug water starts at 3 (`waterMesh.ts:130-132`, `src/core/mapgen.ts:12`), and the lock quad (2.4)
  overlaps the feeder's end (2.2). A map-placed ripple matches in both layers, but the overlaps are
  drawn twice at opacity 0.88, so AC-26's seam check should look there. This is true today too.
- **Stale comment:** `waterMesh.ts:366` says the feeder's "ripples flow toward the lock". Nothing
  flows toward the lock.
- **Studio wording** calls it "Still canal water" (`src/studio/subjects.ts:164-167`).

## Already there

- A shared material with map position in the shader, and time as a uniform (`waterMesh.ts:11-25,
89-117`).
- A very slow drifting tonal layer (above): part of the effect, far too slow to notice.
- Tileable mipmapped noise, `softNoise` in GLSL with a TypeScript mirror `softAt`
  (`src/view/brushwork.ts:82-176`), already bound to the water material. Mipmaps average it to its
  mean far off, which is the guard against flicker.
- Level water at one height (`waterMesh.ts:259-260`, pounds AC-1).
- Cloud shade already drifts across the water.
- Live look settings reach the water every frame.

## Seams

- **Config:** three keys in `Config['look']` (`src/core/config.ts:90-93`, defaults `:261-263`) and
  three rows in `src/ui/panel.ts:121-123`. Copy config follows. Nothing is copied into the map.
- **View/Frame:** `CanalWater.update` (`waterMesh.ts:242`) needs `dt` as well as `time`.
  `applyWater`'s signature (`:111`) is also used by `src/studio/land.ts:227` and
  `tests/waterMesh.test.ts:347`.
- **New small module** (for example `src/view/waterRipple.ts`) shaped like `CloudShade`: uniforms,
  `update(dt, look)`, GLSL, and a TypeScript `at(x, z)` mirror. AC-24 can then be tested as
  `tests/cloudShade.test.ts:19-52` tests AC-17. It also keeps `waterMesh.ts` (457 lines, over the
  whole-Read limit) from growing.
- **AC-26's unit test:** every mesh in `CanalWater.group` uses the one material, and the ripple
  takes `vWorld`.
- **Not needed:** `Activity`, undo changes, build queue, `CLEARABLE_KINDS`. No reason for `Game` or
  `src/core` to grow beyond the config keys.
- `tests/liveColours.test.ts` covers colour settings only.

## Look-dev

- The `water` subject exists (`src/studio/subjects.ts:162-169`; `waterScene`, `fullWater`,
  `src/studio/land.ts:199-248`), with low, top-down, default-view and closest-zoom cameras. It has
  no furthest-zoom camera (150 units, AC-28).
- Orbit mode animates with real time (`src/studio/main.ts:191`). Contact sheets are still: views get
  `frame(0, 0)` (`:79`) and three identical draws (`:137`).
- The subject is one gently curving dug canal: no lock, feeder or outflow, so seams show only in
  the game.
- The studio has no tuning panel, so finding starting values means editing defaults (or adding URL
  parameters or a panel).
- **No video tooling in the repo.** `qa/studio.spec.ts` only takes screenshots; nothing uses
  `recordVideo`. `docs/studio/bridge-building.gif` exists (commit 9c13377) with no script for it.
  `docs/process/look-dev.md:17-19` suggests a small 480x270, 10 fps GIF. A real-time screen capture
  under SwiftShader would stutter, so step the frame with a fixed `dt` (a few lines in the studio)
  and assemble the frames. Which encoder the environment has was not checked.

## Performance risks

- **Water on a map:** one strip up to about 5.35 units wide (`canal.width` 2.5 plus sides) along the
  feeder, lock, dug line and outflow, on a map about 128 units across: a few percent of the ground,
  though transparent and larger on screen at closest zoom.
- **Cost:** the water shader already runs `paintedSky` (many texture reads) plus three noise reads
  per pixel. Two or three more reads are small. No new geometry, draw calls or render targets.
- **Per frame:** a few uniforms; does not grow with the map. (The ribbon is already rebuilt every
  frame, up to 1000 samples, `waterMesh.ts:257-302`; the ripple should add nothing there.)
- **SwiftShader:** low risk. QA speeds game time up (`QA_TIME_SCALE`, default 6,
  `src/main.ts:415`), so ripples move faster in its waits, and screenshots catch them at varying
  phases; `qa/judge.ts:83` already lists water ripples as noise.
- **Flicker:** keep the ripple's finest feature well over a pixel at 150 units (about 9 px per unit
  at 1080 px tall) or let mipmaps flatten it.

## Build notes

- From the default camera the sky's share on the water is only about 6% (`low` is about 0.045), so
  ripples made by tilting the normal would barely show there. They need to modulate the water's own
  brightness (and any pale touch) directly. Tilting the normal would matter from low views.
- Default view is about 19 px per unit (1080 px tall), so the canal is about 100 px wide before
  foreshortening; closest zoom (8) is about 160 px per unit.
- Drifting a tiling texture reads as a direction and a repeat: use two or more layers, turned from
  each other (as `brushed` and `SKY_TURN` do), at unrelated sizes, drifting different ways.
- Apply strength to colour, not alpha, so the shallow fill front (`sheen`, `waterMesh.ts:125-127`)
  and pounds AC-1 are untouched.
- The sheet's blue wash for the feeder and outflow (`src/view/surveySheet.ts:93-99`) and the village
  well (`src/view/village.ts:276`) are not canal water.
- Change the studio's title and notes, the two comments above, and add a changelog line.
- `npm run fingerprint` covers core state; a view-only change should leave it identical.

## Code map

- `src/view/waterMesh.ts` `f8073ca8e932` water material, shader and the canal water view
- `src/view/cloudShade.ts` `983ef827ac70` drifting cloud shade, the precedent
- `src/view/sunlit.ts` `57d4e96e2402` `paintedLight` view that drives cloud shade
- `src/view/brushwork.ts` `6d0958129166` tileable noise and its TypeScript mirror
- `src/view/sky.ts` `ad298889319e` painted sky the water reflects
- `src/view/view.ts` `3884e38af648` `Frame` and `View`
- `src/view/world.ts` `abc2acf4759f` view list, boat placement
- `src/view/structures.ts` `d5557eb4238e` boat model and its bob
- `src/view/lighting.ts` `651851b1d52b` sun direction
- `src/view/cameraRig.ts` `c858241c4c7a` default camera
- `src/view/surveySheet.ts` `11d3b9a2653a` paper sheet with water wash
- `src/main.ts` `0309a2f029e7` frame loop and clocks
- `src/core/config.ts` `bd3d98f5d816` look settings
- `src/core/mapgen.ts` `7e765e52e526` lock, feeder and outflow layout
- `src/ui/panel.ts` `051321e353e6` tuning panel rows
- `src/studio/land.ts` `53d89b76095d` studio water scene
- `src/studio/subjects.ts` `01721b2078bd` studio subjects
- `src/studio/stage.ts` `6a74cd59d60e` studio cameras
- `src/studio/main.ts` `6210446131dd` studio loop and sheets
- `qa/studio.spec.ts` `e3be183ce604` sheet screenshots
- `qa/judge.ts` `2d9945d66d9c` QA judge's noise notes
- `tests/waterMesh.test.ts` `f64aa0fc0cea` water geometry and colour tests
- `tests/pound.test.ts` `f41014c80234` level-water tests
- `tests/cloudShade.test.ts` `e27b1ec30ca5` drift test pattern
- `tests/liveColours.test.ts` `fad0bcb098b2` live colour test
- `docs/process/look-dev.md` `3f8c8c31e418` studio and video process
- `src/view/waterRipple.ts` `241b482aba4c` the ripple pattern and its shader
- `tests/waterRipple.test.ts` `6f5a55b86a42` ripple drift tests
