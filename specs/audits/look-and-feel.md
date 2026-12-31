# Audit findings: look-and-feel

- Spec: specs/systems/look-and-feel.md (uncommitted change: "Smooth on a phone", AC-24 to AC-31,
  Tuning, Out of scope and the 2026-12-30 decisions)
- Date: 2026-12-30
- Commit: ca40a701f467223b1432dace77f4f85e77b84e4c

Medium thoroughness. **Nothing was run or measured**, on any device or browser: the auditor's shell
only reads. "Read" below means from the code; "inferred" means reasoned from it or from knowledge of
Safari and Apple GPUs that was not checked here. The only measured figures are in `TODO.md:12-16`
(M4 Pro, 1440 x 900 at double resolution, no frame limit, 79 to 104 fps; under SwiftShader trees
about half the cost, which says nothing about a GPU).

## Stages

1. **The bench** (AC-24, and the tools for AC-26): finished, but AC-24 stays unticked until the owner
   has run it twice on each device. Its branch is the "before" for AC-25: measure it there.
   - `?bench` runs the six views in place of the game; `?bench&hold=<view>` holds one still.
     `npm run bench` measures on the Mac and saves `bench-out/<commit>.json`, `-- phone` serves the
     page on the local network, `-- stills` and `-- compare <a> <b>` do AC-26's pictures.
   - Every frame moves the game on by 1/60 s, whatever the clock says, so runs draw the same frames
     and two runs of `stills` are identical to the pixel under SwiftShader.
   - The game draws the untouched map before anything is dug, and the bench must too: dust puffs
     only show if they are spawned before the first frame (see Conflicts).
   - Draw calls, upright at 393 x 660: 285 (woods) to 571 (zoomed out), 607k to 654k triangles.
2. **Unseen savings, steady cost** (AC-25, 26, 27, 30): built; the ACs wait for the owner's figures and
   eyes. Draw calls 353 to 123 in the opening view and 571 to 130 zoomed out, upright; triangles 633k
   to 350k in the opening view; the game's own time a frame about 40% less in Chromium here.
   - The village, lock, quay and crowds are joined by material (`joinMeshes.ts`, `Crowd.join`).
   - Shadows are drawn again only once a caster on screen has moved an eighth of a shadow texel, or
     anything has changed (`shadowPace.ts`). It reads the scene, so new casters need nothing. An
     instanced mesh that reorders itself must count `userData.castRevision`.
   - Trees off screen are left out (`Frame.sight`), but all still cast shadows.
   - Three.js draws a see-through, double-sided material twice, and looks its shader up again each
     time. Flat and additive ones now ask for one pass. **Not the boat:** one pass lights its cloth
     differently.
3. **Unseen savings, hitches** (AC-25, 26, 27, 30): built; the ACs wait for the owner's figures and
   eyes.
   - The owner's iPhone, before any savings (`408fdad`) and part way through this stage (`2cf4f68`),
     typical frame in ms: opening 14.2 to 11.7, woods 12.6 to 8.9, out 22.9 to 12.8, survey 19.8 to
     11.8, digging 44.7 to 36.6, canal 15.3 to 13.6. All but digging then fitted 16.7 ms.
   - **Digging on the phone is the game's own code, not uploads.** Safari there runs it as an engine
     without its optimising compiler does: `node --no-turbofan --no-maglev` gives the same balance
     between parts, about 1.4 times slower. Chrome's figures hide it. Measure with that.
   - So the savings are in work not done: each piece of path's wear is kept (`PathWear`), bare
     ground is followed from its last state (`BareGround`), blocks of canal too far off are skipped
     (`NearestOn`), the lattice search asks only about ground it meets, `Pound.followPath` does nothing
     when nothing that shapes the ground has changed, and a bridge is made a piece a frame, ahead of
     when each piece shows (`Task` in `bridgeModel.ts`). Standing bridges are kept.
   - At `cadef41` the owner's iPhone took 19.1 ms for the typical digging frame and 66 for the worst.
     Its parts (`&parts=digging`, added above this stage) put most of it in the grass, so the bare
     ground now looks only at the rows of the map that changed (`Heightmap.rowChanged`), the path is
     worn again only by its tip, and a bridge's model and road wait until they are first needed.
   - In that slow mode the typical digging frame went from 27 to 4 ms and the worst from about 610 to 95. What is left of the worst is planning the path over the bridge (`rerouteOverBridge`): two
     searches, the longer of 3,260 states. Pruning states too dear or too far off to join saved
     nothing; doing less in one frame would mean spreading it over several.
   - The digging still may differ by a few single pixels: the dust. The bench seeds `Math.random`, and
     Three.js draws from it for each object it makes. With the dust hidden the stills are identical.
   - The bridges' pictures and the shaders are made under the loading screen (`warmUp.ts`).
4. **Visible savings** (AC-28, 29, 31): each proposed from the owner's own figures. Needs the
   phone's defaults, a setting each, and switches on the measuring page.

## Verdicts

The phone target:

- **P1. The game loads and plays through all six views in iPhone Safari today: holds, as far as
  reading can tell.** It is plain WebGL2, touch is built, and the owner has tried touch planning on
  an iPhone (`specs/systems/survey.md:198`). Not run. The tuning panel cannot be opened there.
- **P2. A phone draws exactly what a laptop draws: holds.** There is no phone detection at all.
  Pixel ratio is capped at 2 (the screen's is 3), with antialiasing, a 2048 shadow map and the
  same trees and grass.
- **P3. A page on the phone can run the six views and show figures: holds with new work.** But
  paced frame times in Safari **cannot show a 25% saving** while 60 fps is met: the page must also
  time unpaced renders.
- **P4. Config can have defaults that differ on a phone: wrong as the code stands**, fixable.
- **P5. The ten-minute warm check is practical: holds**, if the screen is kept awake. The game draws
  continuously, and cost grows only a little with play (inferred).

The savings:

1. **Meaningful unseen savings are left: unclear.** CPU waste is plain (several hundred unmerged
   draw calls, per-frame rebuilds, grass bare-ground work while digging). The Mac is probably
   GPU pixel-bound; the phone draws about a quarter of the pixels, so CPU and draw calls are likely
   to count for more there (inferred).
2. **The picture can be held at the same moment: wrong as the code stands**, fixable with a test
   hook. SwiftShader determinism once held: unclear.
3. **Each approved visible saving can have a live setting: wrong in part.** Antialiasing is fixed
   when the WebGL context is made. Pixel ratio, shadow map size, grass and tree detail can be live.
4. **Nothing needs to touch `src/core` game state: holds**, with a caveat. Hitch work may change
   pure functions in `src/core` (`bareGround`, `pathWear`, `waterProfile`), and the fingerprint does
   not cover grass or bare ground (`tests/fingerprint.test.ts:45-75`). Phone defaults change
   `src/core/config.ts` but no game state.

## Conflicts

- **The spec does not say which way the phone is held.** The camera's 45 degree field is vertical
  (`cameraRig.ts:28`), so portrait shows a narrow strip (about 27 degrees across) and landscape a
  wide one (about 87). Draw calls, visible grass tiles and sky share differ greatly, so "six views"
  is two different sets of figures (inferred from the geometry). Safari's toolbars also change the
  canvas height.
- **Phone "at its own screen's pixel density".** The game draws at 2 on the phone's 3
  (`main.ts:32`), and the browser scales it up. The measurement must keep the game's cap, not use
  the screen's 3. A "slightly less sharp" saving on the phone means below 2.
- **Paced figures on the phone say little** (AC-24, AC-31; inferred): Safari paces
  `requestAnimationFrame` at 60 Hz (30 in Low Power Mode), so the typical frame reads 16.7 ms with
  any amount of headroom, and two runs "agree within 10%" trivially. Only missed frames show. The
  spec's 25% rule, and "if together they would reach it", need an unpaced cost per frame too.
- **"On time" has no threshold.** A frame interval under about 25 ms (one and a half refreshes)
  would separate on time from a dropped frame with a coarse timer.
- **AC-29 "has a setting that gives back the full look, live": a phone player cannot reach it.** The
  panel opens only with the backtick key (`ui/keys.ts`, `main.ts` keydown), and the panel on touch
  is out of scope. The setting can exist and be tested, but on the phone, where approved savings are
  on, nothing can turn them off; Reset and Copy config are unreachable too.
- **"On by default on a phone": the word is undefined.** An iPad, a touch laptop, a phone in
  "Request desktop website" mode: the spec does not say which is which. "Laptops keep the full look"
  and "other phones and tablets gain from this" leave tablets open.
- **Antialiasing and AC-29.** `antialias: true` (`main.ts:31`) cannot change on a live context. A
  live setting needs the scene drawn to an own multisampled render target, or a new renderer.
- **Point sprites ignore pixel ratio and viewport size** (`view/goal.ts:71,160`,
  `view/dust.ts:41`): at a lower pixel ratio the dock's sparkles and the dust look larger, and they
  already differ between the Mac and the phone. A pixel ratio saving must scale `uScale`.
- **Contour ink width is in screen pixels** (`terrainMesh.ts` `FRAG_COLOR`, `fwidth`), so a lower
  pixel ratio thickens and softens it. Bears on "harder to read".
- **AC-26 "only scattered single pixels along edges".** Merging meshes changes draw order, so
  coplanar surfaces (windows on walls, `village.ts:129`) could differ in runs, not single pixels.
- **The page shows an fps counter by default** (`config.ts:349` `showFps: true`), on phones too.
- **Older documents still say desktop only:** `AGENTS.md:10`; `specs/game-spec-v0.1.md:240-242`
  ("desktop browsers first ... Mobile follows", which names iPhone 16 and newer);
  `specs/systems/survey.md:182` and `undo-redo.md:147` (the mobile phase). The new spec wins, but
  `AGENTS.md` should change with the build.
- **Outside the spec (inferred, not run):** dust puffs probably never show. `Dust` never sets
  `needsUpdate` on `aSize` (`view/dust.ts:25-28,74`), so the GPU keeps the zeros of the first
  frame. Fixing it changes the picture, so it is not an unseen saving. It still draws 500 points
  and uploads two buffers every frame.
- **Ground uploads are lost between undrawn frames** (`terrainMesh.ts` `sync` clears its update
  ranges each time). Play draws every frame, so it never shows; `stills` settles undrawn, so its
  digging view has a few dozen stale pixels, the same before and after. Left as it is: out of scope.

## Already there

- **Phone play:** pointer-event touch planning and camera (`ui/touchInput.ts`,
  `view/touchCamera.ts`, `main.ts` pointer handlers), `touch-action: none` and a `device-width`
  viewport (`index.html`), an undo button (`ui/undoButton.ts`), and phone-sized touch tests in
  Chromium (`e2e/sandbox.spec.ts:131`, `qa/playthrough.spec.ts:796-901`, 390 x 844). No WebKit run.
- **Loading in Safari (read):** one self-contained file (`vite.config.ts`), target es2022, no
  newer `Set` methods or `OffscreenCanvas`, a `webkitAudioContext` fallback (`ui/audio.ts:22`).
  Textures are 512 px or less. Three handles context loss and restore itself
  (`WebGLRenderer.js:405-406`); the game adds nothing, and recovery is untested.
- **Hosting:** a push to `main` deploys the built game to GitHub Pages over HTTPS
  (`.github/workflows/ci.yml:45-48`, `pages.yml`).
- Pixel ratio capped at 2 (`main.ts:32`).
- Trees: 9 instanced meshes (`trees.ts:56-83`); only half the leaf cards cast shadows
  (`trees.ts:62-64`, `treeShapes.ts:228-231`); leaves use Lambert; unchanged trees not rewritten.
- Grass: baked per 8-unit tile and culled by tile; far tiles draw only the tufts still showing, as
  2 blades instead of 5 beyond `grassNear` (`grass.ts:186-220`); none beyond `grassFar`; dabs read
  once per tuft.
- Terrain re-uploads only changed rows. Terrain draws after trees and buildings, and sky after
  land.
- Revision or key checks skip rebuilds: survey sheet, model sides, hachures, paper cut-outs,
  retaining walls, path bridges, village path.
- Bridges are merged by material (`bridgeModel.ts:405-432`). Paper cut-outs and shimmer shells cost
  nothing when hidden. There is no hover shimmer on touch.
- An fps counter (`main.ts:547-554`): 0.5 s average, no slowest frames.
- `window.__canalBoat` (`main.ts:418-505`): `digRoute`, `digStraight`, `survey`, `approve`,
  `toggleLock`, `setTimeScale` (0.1 to 16, so it cannot stop time), `toScreen`, `points`. In
  production builds too. It cannot set the camera.
- Measuring: `src/bench` and `qa/bench.ts` (stage 1).

## Seams

- **Phone defaults (P4).** `DEFAULT_CONFIG` (`config.ts:223`) is one constant, and `src/core` may
  not read `window`. So detect outside core (`main.ts` or a small `ui` module) and hand
  `ConfigStore` the device's defaults:
  - `ConfigStore.reset` (`config.ts:404`) copies `DEFAULT_CONFIG`; it must use the device's.
  - `persist` (`config.ts:415`) stores the whole config on any `set` or `reset`, so saved settings
    pin every key, including device ones. A new key absent from an old save takes the device
    default; an existing key (`nature.grassNear`, `grassFar`) keeps the saved full-look value.
  - Copy config (`main.ts` `copyConfig`) exports phone values on a phone; pasted back as defaults
    they would reach laptops.
  - `tests/panel.test.ts` checks only `DEFAULT_CONFIG` (every key has a control, inside its slider
    range): the phone set needs the same check. `tests/config.test.ts` is unaffected if detection
    defaults to "laptop" in Node.
  - Views that read `DEFAULT_CONFIG` directly (`flowers.ts:119` area, `village.ts` `GreenPath`,
    `cargoBoat.ts` default argument) read only colours.
  - The studio and the QA phone run need a stated choice: a test for pointer and screen size
    would make the 390 x 844 touch run a "phone", and change its screenshots.
- **New settings:** `look` keys plus a panel row (`ui/panel.ts:115` onward). Pixel ratio and shadow
  map size live outside `World`: apply them in `applyLook` (`main.ts`, hooked by `store.onChange`)
  and `Daylight.apply`, which the studio shares. A live shadow size change must dispose
  `sun.shadow.map` and set it to null.
- **View/World:** tree detail by distance belongs in `TreeField` using `Frame.eye`, as grass does.
  `TreeField.matrixOf` and `slots` assume one mesh per tree (`tests/trees.test.ts:29-30` expects at
  most 9 meshes), so chunking or LOD changes both.
- **Bench page and hooks** (AC-24, AC-26) want a small module of their own, not more of `main.ts`
  (569 lines): set the camera, stop the rAF loop, set animation time and cloud offset, step the
  game in fixed steps, render and time, show the figures on the page.
- **Revision counters** serve on-change work from the map's side (`site.revision`), not animation
  (people, boat, falling trees, gates, rising walls).
- **Not needed:** `Activity`, undo changes, build queue, `CLEARABLE_KINDS`. `Game` need not grow.

## Look-dev

- Plainer far trees and thinner far grass need a studio subject showing near and far forms side by
  side, and the owner's sheet approval (`docs/process/look-dev.md`), before the with and without
  views.
- The studio passes no `Frame.eye` and has its own cameras (`studio/stage.ts`), so a distance form
  needs a subject that forces it. The studio is dev-server only; sheets are reviewed as images.
- Pixel ratio, antialiasing and shadow map size are not entities: judge them from in-game views, on
  the phone's own screen.

## Performance risks

### What a typical map holds (default settings, read; same on a phone)

| Thing                           | How many                                                   | Draw cost                                                                                           |
| ------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Terrain                         | 256 x 256 grid                                             | 1 call, 65k vertices, 130k triangles, never culled; dearest ground shader                           |
| Trees                           | over 300 (`tests/trees.test.ts:27`)                        | 9 calls plus 9 in the shadow pass; about 300 to 600 triangles each; double-sided alpha-tested cards |
| Grass                           | up to about 48k tufts, 256 tiles (512 meshes)              | a call per visible tile, 5 or 2 triangles a tuft; no shadows; tens of MB of buffers                 |
| Village                         | 9 buildings                                                | about 150 to 250 unmerged meshes, about 75 casting; `MeshStandardMaterial`                          |
| People                          | 10                                                         | about 90 meshes, all casting: about 180 calls in view                                               |
| Lock, quay                      | 23 and 18 meshes                                           | about 60 calls with shadows                                                                         |
| Flowers                         | 40 patches of 7 to 15                                      | 2 instanced calls, Standard material, never culled                                                  |
| Sky, water, sheet, sides, banks | a few each                                                 | pixel cost; sky and water run `paintedSky` (about 12 texture reads a pixel)                         |
| Screen                          | Mac 2880 x 1800; phone at ratio 2, about 1 to 1.4 M pixels | 4x MSAA on both                                                                                     |
| Shadow map                      | 2048 x 2048 (4.2 M texels)                                 | every frame; several times the phone's screen pixels                                                |

A view that shows much of the map is probably several hundred draw calls (inferred; read
`renderer.info` to confirm).

### Likely to dominate on the iPhone (all inferred)

- Draw calls on the CPU: WebKit's per-call cost, several hundred calls, twice for casters.
- The shadow pass: a 2048 map beside a small screen.
- Foliage: alpha test and double-sided cards defeat the tile GPU's hidden-surface removal.
- Heat: the same work every frame for ten minutes; a warm phone has less than a cool one.
- Hitches: the bare-ground and path work while the crew digs, on one CPU core.

### Unseen candidates

"Sure" is how sure the auditor is that the waste exists, not how much time it takes.

| Candidate                                                                  | Where                                                                 | Cost        | Sure                           | Note                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------- | ------------------------------ | ------------------------------------------------------------------- |
| Bare ground worked out again on each `site.revision` change                | `grass.ts` `markBare`, `core/bareGround.ts`                           | CPU         | high                           | stage 3: followed from its last state (`BareGround`)                |
| Village path repainted every frame while a re-route is laid                | `world.ts`, `terrainMesh.ts` `setPath`                                | CPU, upload | high                           | stage 3: each piece's wear is kept, only the changed range uploaded |
| Retaining walls rebuilt 30 times a second while building                   | `retainingWalls.ts:28-52`                                             | CPU, upload | high                           | all runs, with normals                                              |
| World matrices recomputed for every object each frame (about 1,000)        | `grass.ts` `bake`, static meshes                                      | CPU         | medium                         | `matrixAutoUpdate = false`                                          |
| Three-byte vertex attributes (`aDab`, grass `normal`)                      | `grass.ts` `bake`                                                     | CPU, upload | low                            | Metal wants 4-byte alignment and may convert them; pad to four      |
| Water buffers for 1000 samples re-uploaded; `profile()` allocates          | `waterMesh.ts:187-255`, `core/lockRun.ts:194-215`, `core/water.ts:43` | CPU, upload | high, small                    | about 48 KB a frame                                                 |
| Survey guide rewrites wash and ink buffers each frame, even with no line   | `surveyGuide.ts:335-520,555-665`                                      | CPU, upload | medium, small                  |                                                                     |
| Bridge checks and `JSON.stringify` keys each frame                         | `pathBridges.ts:46-80`, `pathCutouts.ts:68-72`                        | CPU         | high, small                    |                                                                     |
| Dust loop with no dust; per-frame garbage (`thin`, `flags()`, key strings) | `dust.ts:78-95`, `grass.ts:208-216`, `core/game.ts:204-209`           | CPU         | high, tiny                     |                                                                     |
| Flowers never frustum-culled                                               | `flowers.ts:119`                                                      | GPU vertex  | high it exists, low it matters | trees are, since stage 2                                            |
| Painted sky baked once to a texture                                        | `sky.ts`                                                              | GPU pixel   | low                            | risks a softer picture                                              |

### Visible candidates (guesses until measured; on phones only if approved)

| Candidate                               | Chance of 25% of a phone view           | Live?                        | Note                                    |
| --------------------------------------- | --------------------------------------- | ---------------------------- | --------------------------------------- |
| Shadow map 2048 to 1024                 | possible on the phone, unlikely the Mac | yes, dispose the map         | coarser edges                           |
| Pixel ratio 2 to 1.5 (44% fewer pixels) | possible if fill-bound                  | yes, `setPixelRatio`         | fix point sprites                       |
| Antialiasing off or 2x                  | unlikely on a tile GPU                  | only through a render target |                                         |
| Fewer leaf cards on far or all trees    | possible in woods and zoomed out        | yes                          | studio first                            |
| Shorter grass reach or lower density    | possible in the opening view            | already is (`nature.*`)      | fewer tiles also means fewer draw calls |
| Lambert instead of Standard             | unlikely                                | yes                          |                                         |

Three 0.187's `PCFShadowMap` takes five taps at any radius (`shadowmap_pars_fragment.glsl.js:150-185`),
so shadow softness itself costs nothing.

### Warmth and growth over play

- The loop never stops while the page is visible (`main.ts:508-556`); clouds, water and people
  always move. So leaving a view open heats the phone much as play does.
- With play, only the dug line grows things: canal samples (water capped at 1000), walls, bridges
  (a few merged meshes each), path scars, undo history (memory only, no per-frame cost). One map
  holds one canal, so growth is bounded. No per-frame leak was found; not profiled.

### QA's software renderer

Likely to slow it: an extra render target, a depth prepass, a copied static shadow map, or more
meshes. Merged meshes help it.

## Build notes

- **The owner's iPhone and Mac are the only real GPUs.** `/build` cannot settle AC-24, AC-25, AC-31
  or any 25% claim in the cloud. It must hand the owner a command and a page to open, and wait.
- **One bench page for both devices** is simplest: a flag such as `?bench` in the built game, which
  runs the six views and prints a table. Ways onto the phone:
  - GitHub Pages (HTTPS): nothing to set up, but the bench must be merged to `main` first, and each
    saving measured only once deployed.
  - LAN, for unmerged work: `npm run build && npm run preview -- --host`, then open the printed IP
    address on the same network (macOS may ask to allow connections; use the address, not a
    hostname, which Vite may block). Plain HTTP is not a secure context, so
    `navigator.clipboard` and wake lock are unavailable (inferred): show figures on screen.
  - `npm run dev -- --host` also serves `studio.html`, but unbundled code gives worse CPU figures.
  - A built file sent to the phone and opened from Files is unlikely to run properly (inferred).
- **Two figures per view:**
  - Paced: rAF intervals over a fixed time: typical, 99th percentile, share on time.
  - Unpaced: render N frames in a loop, each closed by a one-pixel `readPixels`, in short batches so
    Safari does not stall or drop the context. It serialises CPU and GPU, so it overstates a real
    frame, but compares before and after. Safari offers no GPU timer query (inferred), and its
    `performance.now` is about 1 ms coarse (inferred): time batches, not single renders.
  - Also report CPU time (update and submit) and `renderer.info`.
- **The Mac command** (AC-24): a new Playwright config or a script that opens the same page. Drop
  the SwiftShader args that `playwright.config.ts`, `qa/playwright.config.ts` and
  `qa/studio.config.ts` set; print `UNMASKED_RENDERER_WEBGL` and fail on SwiftShader; run headed
  (the headless shell may not use the GPU, unverified); set `deviceScaleFactor: 2`; add
  `--disable-gpu-vsync --disable-frame-rate-limit`.
- **Fair runs:** ignore saved settings (use the device's defaults), seed 7, fps counter off, state
  the orientation, screen size and ratio with the figures, phone not in Low Power Mode, same
  charging state.
- **The six views:** fixed camera values for seed 7. Zoom limits are `camera.minZoom` 8 and
  `maxZoom` 150; the opening is distance 46, polar 1.0 (`main.ts` `build`). The camera follows work
  and boat (`rig.track`), so stop tracking. `rig.target.y` eases by 0.2 a frame: let it settle.
  Time crew digging and the moving boat over a fixed run of fixed game steps. `digRoute` digs
  synchronously and may block a phone for seconds.
- **Warm run** (AC-31): the page should drive ten minutes itself (keep rendering, or cycle the
  views), then measure again. Keep the screen awake: `navigator.wakeLock` (HTTPS only) or Auto-Lock
  set to Never.
- **To hold a moment (AC-26):** animation `time` (`main.ts`), `game.time`, the `cloudShade` offset
  (at `look.cloudSpeed` 0 from page load it stays at its start), eased amounts (contour fade, reach
  wash, shimmer, lock gates), `Math.random` in dust, and the overlays (fps, opening hint after 9 s,
  banner, undo button).
- A visible saving's test (AC-29) can check renderer or view state in Node, except pixel ratio and
  antialiasing, which need the renderer behind a small function a test can call with a fake. Test
  both the phone and the laptop default.

## Code map

- `src/main.ts` `36f7f706301a` renderer, frame loop, input, test hook
- `src/bench/views.ts` `6be679f79b6a` the six views and how each is reached
- `src/bench/measure.ts` `c241cadb2b79` timing, paced and unpaced
- `src/bench/stats.ts` `bbf005d80cbe` what the figures mean
- `src/bench/page.ts` `d24ff41eb0db` the page, the warm run, holding a view
- `qa/bench.ts` `050f2e5c1978` the Mac command, serving the phone, stills
- `src/core/autoDig.ts` `424cbc31b272` digging the route at once
- `src/boot.ts` `17271b6edde8` start-up
- `index.html` `9ca2b4ed177e` viewport, overlays, hint
- `vite.config.ts` `7a001bbe99be` one-file build
- `src/ui/loadingScreen.ts` `86c8a1e34d55` loading screen
- `src/ui/touchInput.ts` `613f8ca66884` touch gestures
- `src/view/touchCamera.ts` `bd45294fa714` touch camera
- `src/ui/panel.ts` `ce8fef3cbd11` tuning panel and schema
- `src/core/config.ts` `88a8f344f546` defaults and saved config
- `src/view/world.ts` `525d25a8b2e5` view list, path repaint, picking
- `src/view/view.ts` `58c66fa74070` `View` and `Frame`
- `src/view/lighting.ts` `651851b1d52b` sun and shadow settings
- `src/view/sunlit.ts` `57d4e96e2402` shared material patch
- `src/view/cloudShade.ts` `983ef827ac70` cloud drift
- `src/view/sky.ts` `ad298889319e` painted sky
- `src/view/brushwork.ts` `6d0958129166` brush texture and shader
- `src/view/terrainMesh.ts` `5dc48258f847` ground mesh, shader, uploads
- `src/view/materials.ts` `e65409e3abb2` building materials
- `src/view/waterMesh.ts` `0c351573ad48` water
- `src/view/trees.ts` `c4f5a8433c4b` instanced trees
- `src/view/treeShapes.ts` `d0f902b1b760` tree geometry
- `src/view/treeMaterial.ts` `f6e281976f1f` leaf material
- `src/view/leafTexture.ts` `7857115d14b4` leaf textures
- `src/view/grass.ts` `4a338c499cff` grass tiles, thinning, bare marking
- `src/core/grass.ts` `36ff9fe548c3` tuft scatter and fade
- `src/core/nearestOn.ts` `585d5e4a30ad` the nearest canal sample to a point
- `src/core/pathWear.ts` `7337e8cd123c` how worn the ground is by the path
- `src/core/bareGround.ts` `3e9e47756088` where grass cannot grow
- `src/view/flowers.ts` `98aa7467e42c` instanced flowers
- `src/view/village.ts` `c8e98cdd963c` buildings, well, green path
- `src/view/masonry.ts` `c9d11007a718` banks, quay, walls
- `src/view/structures.ts` `b25316e69a78` the lock
- `src/view/people.ts` `79368317e201` crowds
- `src/view/cargoBoat.ts` `960954244424` boat model
- `src/view/boatView.ts` `4fb439d8070a` boat placement
- `src/view/dust.ts` `7a7c71b3d18a` dig dust
- `src/view/goal.ts` `ea7209fedc5a` dock beam and sparkles
- `src/view/joinMeshes.ts` `f007fd40fe58` many small parts as one mesh a material
- `src/view/warmUp.ts` `c2c054c5d2d1` first-use work done under the loading screen
- `src/view/shadowPace.ts` `065dc5b1a81f` when the shadows are drawn again
- `src/view/shimmer.ts` `2f22bbff1be8` hover shells
- `src/view/surveyGuide.ts` `e21b61afd3ac` survey drawing
- `src/view/surveySheet.ts` `11d3b9a26534` sheet round the model
- `src/view/modelSides.ts` `969a0f6636ec` cut face
- `src/view/retainingWalls.ts` `c4cd97c1c1c2` walls rising
- `src/view/pathBridges.ts` `4d35dde7d06c` bridges and roads
- `src/view/pathCutouts.ts` `da51f27e2a0a` paper bridges
- `src/view/bridgeModel.ts` `a081f9fc3525` merged bridge meshes
- `src/view/paperCutouts.ts` `035041162b14` paper items
- `src/view/hachures.ts` `664e2b76cd46` slope strokes
- `src/view/cameraRig.ts` `c858241c4c7a` camera
- `src/core/clock.ts` `6810dfda7ea1` frame steps
- `src/core/game.ts` `5424ceb5301f` core loop and preview getters
- `src/core/pound.ts` `9ba37c0c74df` ground round the canal, `follow`
- `src/core/changes.ts` `67ae8d93bc53` undo changes
- `src/core/mapgen.ts` `7e765e52e526` counts of trees, flowers, houses
- `src/core/heightmap.ts` `3921c6056b0c` grid size
- `src/core/lockRun.ts` `f8754b304033` water profile
- `src/core/water.ts` `2d85bc34dc0b` water depths
- `src/core/site.ts` `ac094b847a12` summed revision
- `src/studio/main.ts` `85c95f747b3f` studio renderer
- `playwright.config.ts` `23344cece5b6` e2e browser args
- `qa/playwright.config.ts` `ef7a91e652bb` QA browser args
- `qa/studio.config.ts` `e739b4952f11` sheet browser args
- `qa/studio.spec.ts` `83ddd7999b27` contact sheets
- `qa/playthrough.spec.ts` `540c1688a1c9` QA run, settings, phone run
- `e2e/sandbox.spec.ts` `dddf1c884032` phone-sized touch tests
- `tests/panel.test.ts` `d66fbc94a880` panel covers the defaults
- `tests/config.test.ts` `2e839d7a0645` config store
- `tests/trees.test.ts` `0d030d495ebb` tree view tests
- `tests/fingerprint.test.ts` `1d2c5c23497a` what the fingerprint covers
- `.github/workflows/pages.yml` `4a69f1f3ca3c` Pages deploy
- `.github/workflows/ci.yml` `ebd206614e3e` when it deploys
- `package.json` `327b22660fa9` scripts
- `AGENTS.md` `2bf9953dc51b` says desktop only
- `specs/game-spec-v0.1.md` `2d9550490ffa` the older platform plan
- `specs/systems/survey.md` `9589cd510469` touch decisions
- `TODO.md` `06c37f585a1e` earlier speed figures
