# Audit findings: survey

- Spec: specs/systems/survey.md (audited with uncommitted edits of 2026-12-31: compass in a stone
  drum, wax seal, press and release, no opening hint, undo drains the canal)
- Date: 2026-12-31
- Commit: 66359f35518861ba6551eb8dbc0b2c9fa220be16

Read from the code; nothing was run (no tests, no game, no browser). Geometry and timing figures
are worked out by hand from the default settings; statements on browser pointer events rest on the
Pointer Events standard.

## Verdicts

### The stone drum

1. **Room at the first end: holds.** The end is 6 units from the lock's middle (`STUB_START` 3 and
   six steps of 0.5, `src/core/mapgen.ts:12`, `:443`). The closed gates lie across at 2.2 (to 2.35),
   3.65 short of the end; the stonework reaches 2.9 (`src/view/structures.ts`); open leaves reach
   about 4.0 to 4.2, 1.24 either side (`src/core/lockGates.ts`, `gateNarrows`). Balance beams swing
   upstream. A drum as wide as the bed (radius 1.25) starts at 4.75: clear of everything, open
   gates included. Up to about 3.6 across it would still miss them. The boat waits with its bow at 2
   (`LOCK_BOW`).
2. **Gone before gates and water: the gates never reach it; the water does, almost at once.** The
   gates start on the press (`LockStructure.update`, about 63% open in 0.6 s) but stay short of the
   drum. The front runs at `water.frontSpeed` 9.5 units/s and its first step covers the 3 units to
   the first sample (`LockRun.distAtFill`), so water starts to show at the drum's near side about
   **0.2 s** after the weir opens and reaches the end at about **0.4 s** (it eases in over 5
   samples, `FRONT_LENGTH`). A fade longer than about 0.2 s is overtaken. The water stands at the
   land's level, below the drum's top.
3. **Bed and bank heights available to a view: holds; "the banks" is not defined.** The view can
   read `hm.surfaceAt` (carved) and `hm.groundAt` (the land as it was), and `bedAt`, `edgeOf` and
   `cuttingReach` are exported (`src/core/earthworks.ts`). The bed is
   `max(level, ground - maxCutting) - depth`. So above the bed the sides rise: 1 (`canal.depth`) on
   level land and embankments, up to 2.5 (`depth + maxCutting`) in a cutting or where the bed climbs;
   the towpath's side of an embankment or level stretch is 0.3 higher (`towpath.height`), and on a
   cross slope the two sides differ. In a deep cutting the drum is a pillar 2.5 or more tall. The
   spec should say: the water's-edge height (bed + depth, the same everywhere) or the land at the
   cut's top (the higher side). A drum no wider than the bed (2.5) is never cut into by a bank at
   any height, so this is about how well it is seen.
4. **Clear of walls, towpath and spoil: holds. Bridges: no.** Stone banks and holding walls stand
   outside the channel, the towpath starts past the banks (2.75 and more from the centre line,
   `src/core/towpath.ts`, `src/core/keepOut.ts`), and there is no spoil. But **a path bridge can
   stand right over the end**: `bridgeSites` (`src/core/pathCrossings.ts:208`) clamps the bridge to
   the line's samples, the end included, so a line that stops just past the village path gets a
   bridge 3.2 wide over it, its arch 1.6 over the water. The drum then stands under the deck, seen
   only along the canal.
5. **Contradictions: only small ones** (Conflicts).

### Assumptions of the first audit

- **A placed plan held apart from the cursor line: wrong for a mouse.** Core keeps only
  `Surveyor.current` (`src/core/surveyor.ts:14`); `pointermove` re-aims every time
  (`src/main.ts:282`). `TouchInput.aimedAt` is set mid-slide too.
- **One "can start" condition, false once joined: wrong.** Inline in `Game.beginSurvey`
  (`src/core/game.ts:164`); nothing checks `site.connectedToDock`. The spec asks for it.
- **Diggable known to a view: holds** (`game.survey.status === 'ok'` and `points.length > 0`).
- **Weir states, undo-close equals the lock press, history untouched: holds** (`toggleLock`,
  `src/core/game.ts:244`).
- **Nothing depends on the hint: wrong.** `e2e/loading.spec.ts`'s `open` helper observes
  `getElementById('hint')!`, which would throw and break every test using it.
- **No other drawn control: holds.**
- **The mouse acts on pointer down today** (`src/main.ts:221-257`); release needs new code.

## Conflicts

### Within the spec

- "Not holding the end: a tap anywhere but **the canal end** does nothing" should say the compass.
- "A fingertip-sized radius, **wider than the cursor's**": the cursor's snap radius is 3 world units,
  about 47 px at the default zoom on a 600 px tall window, against 32 px for a finger.
- "Gone before the gates **or the water** reach it" with a `compassFade` of unstated length (verdict
  2). Either the fade follows the water front (`lockRun.frontDist`), or it is under about 0.2 s, or
  the water rises round a fading drum.
- "Just above the banks" (and AC-34) has no definition of the banks (verdict 3).
- AC-11 still says "away from the target stake", and AC-19's ticked QA run taps the stake.

### Gaps the drum brings

- **Under a bridge** (verdict 4): only trees and houses are said to hide it. A bridge would hide the
  compass, the one prompt, after an ordinary line.
- **The seal under a paper bridge:** a placed line ending at a path crossing puts the seal inside
  the cut-out. Stakes there are removed for that reason (`src/view/guideState.ts:35`, `onDeck`).
- **Very short lines** (under about 1.5 to 2 units) put the seal inside the drum, hidden.

### Against the code

- **Picking a raised disc:** today the mouse picks by the ground point under the cursor
  (`game.nearEnd`) and touch projects points at `surfaceAt` (`src/main.ts:200`). Under a disc 1 to
  3 units above the bed the ground hit lands about 1.5 to 4.5 units further off, past the snap
  radius. Pick on screen, or on a plane at the disc's height, and give `beginSurvey` the end itself.
- **Camera moving under a held press** does not abandon it (spec): release must test the pointer's
  own travel, not a hit test on the moved disc.
- **Compass and path end while the crew digs:** `path.end` moves each frame; a fading drum must hold
  its place.
- **The compass never pulses**; today's end ring does (`src/view/surveyGuide.ts:344`, `:359`).
- **The refusal sound** is `onInvalid`, fired only by `approveSurvey`; a refused placement must too.
- **The scrap with water in and no line:** `undoLook` (`src/ui/undoButton.ts:21`) needs the water
  state.

### Code that describes or relies on the old behaviour

- Click-to-approve: `src/main.ts:245-253`; `TouchInput.tap` / `onStake`
  (`src/ui/touchInput.ts:177-196`) and its class comment; panel help text (`src/ui/panel.ts:230`);
  `README.md` lines 29, 57-61, 67; the `touchSnap` comment in `config.ts`.
- Hint: `index.html:84-97`, `:196`; `src/main.ts:486-495`, `:579`; `UndoButton.lift` and
  `transition:bottom` unused; studio `openingHint` and two `undo-button` tiles
  (`src/studio/subjects.ts:113-121`, `:260-281`, `docs/studio/undo-button.jpg`);
  `src/bench/page.ts` hides `#hint` (harmless).
- `Game.undo` (`src/core/game.ts:220`) refuses with the weir open; `window.__canalBoat.undoAll`
  (`src/main.ts:448`) would drain and stop (no caller).

### Tests and QA to change

- `tests/game.test.ts:307` (undo false with the weir open).
- `tests/undoButton.test.ts:26`, `:50` (hidden with water and no line; dimmed while water is in).
- `tests/touchInput.test.ts`: the `pickUp` helper and put-down tap the flat end; "a touch held too
  long is not a tap" (not on compass or seal); `:157`, `:168`; its fake `screen` has no height.
- `tests/surveyGuide.test.ts:35-60`, `:161-170`: ringed end, hover swell.
- Everything that presses the canal end by position (`e2e/loading.spec.ts`,
  `e2e/sandbox.spec.ts:182`, QA steps): `toScreen(end)` is the bed, not the drum's top; the QA hook
  needs the compass's screen point.
- `qa/playthrough.spec.ts`: `approve` (`:297`), `approve-dock` (`:460`) need a second click;
  `phone-approve` (`:881`); `phone-start` (`:834`); `undo` expect text (`:336`); comments.

### Acceptance criteria

- survey: unticked AC-1, 3, 10, 14, 15, 18, 21 to 34. Ticked ones to recheck: AC-11, AC-17, AC-19.
- undo-redo: AC-4, AC-8, AC-9, AC-11 **and AC-12** ("above the opening hint"), Behaviour lines 39,
  51-59, the 2026-12-23 hint decision.
- camera-and-controls: lines 21 and 47, the hint in "Out of scope", its open question.
- water-and-lock (`draft`): line 48. look-and-feel: line 143, AC-21, "Survey marks" (line 161).

## Already there

- Touch place-then-approve, act on release, second-finger restore, `pointercancel`
  (`src/ui/touchInput.ts`). Pointer capture on every down (`src/main.ts:223`).
- Cancel by tap on the end, right-click, Esc, undo, opening the lock.
- Hover on the end: pointer cursor and buildable line.
- No tool while water is in or the crew works (`showTool`, `src/view/surveyGuide.ts:346`).
- Wooden taps; dimmed scrap and nudge; redo untouched by the weir.
- The dock's flat wax seal, shown when the digging reaches it (`surveyGuide.ts:432`).
- Bed, land and cut reach helpers for the drum's height (`src/core/earthworks.ts`).

## Seams

- **No** Activity, undo change, build-queue planner or `CLEARABLE_KINDS` entry.
- **Core, small:** `canSurvey` (with "not connected"; `surveyAndDig` then returns false once
  joined); `Game.undo` closes an open weir via `toggleLock`. Placed state in `Surveyor`, so cancel,
  undo and the weir clear it; touch restore restores it too. **The drum's stand** (bed, bank height,
  top) as a pure function beside the earthworks, so AC-34 tests it on seeds 1 to 12.
- **A press unit** shared by mouse and touch (what was hit, travel, abandon reason, release), and the
  mouse survey moved out of `src/main.ts` into a module with a host, like `TouchInput`.
- **Show conditions** on `GuideState` / `guideStateFor`.
- **Views:** a class each for drum-and-compass and seal, not more in `surveyGuide.ts`. Recompute the
  drum's height when `site.revision` changes (settings reshape the ground live, though not while
  water stands, `Game.update`).
- **Config:** `compassSize`, `sealSize`, `drumRise`, `compassFade`, `compassSink`, `sealBreak` in
  `src/core/config.ts` and `src/ui/panel.ts` (near `:111`; `tests/panel.test.ts` requires all).

## Look-dev

- **Drum and compass:** show it standing in a trench: level land, a deep cutting (tall pillar), an
  embankment, under a bridge; brass up and sunk; the chalk halo against grass and mud; fading. The
  stone should match the game's painted stonework (`src/view/materials.ts`).
- **Seal:** blank, squashed, stamped, cracking and flaking (a small GIF may help), beside the dock's
  flat seal and gilt rose and inside the goal column, staff and motes.
- No environment map in the game, so metallic `MeshStandardMaterial` looks dark: paint the shine.
- The `undo-button` subject loses its hint tiles.

## Performance risks

- One drum, one brass disc and one seal at most; a few draws. Flakes as one instanced or merged mesh.
- Per frame: visibility, fade, sink or squash, break. Height only on revision change.
- **A fading solid:** a transparent cylinder shows its far side through itself and sorts against the
  water; a dissolve or a quick sink avoids it.
- **Shadows:** a drum that casts one makes `ShadowPace` redraw when it shows, hides or moves, and the
  shadow does not fade with it (`src/view/shadowPace.ts:89`). Keep the moving brass and the wax off
  `castShadow`.
- Build both with the guide so `warmUp` compiles them and uploads textures.
- iPhone survey view: 15.6 ms typical (look-and-feel, "Measured"); negligible. The bench's `survey`
  view places no line, so it draws no seal. SwiftShader: nothing significant.

## Build notes

- **Seal timing.** Shows from placement to the approving release, then for `sealBreak` seconds. After
  approval `game.survey` is null and `onDigStart` carries no points: the view remembers the end, and
  tells approval (phase `clearing`, `digging`, `building`) from cancel (`idle`).
- **Dock seal:** `connectedToDock` turns true during digging, within 2.5 of the dock.
- **Mouse pointer events:** a second button pressed while left is held sends no `pointerdown`, only
  `pointermove` with new `buttons` (and `contextmenu`), and `pointerup` waits for all buttons. A
  mouse `pointercancel` runs `endDrag`, the same as a release (`src/main.ts:305`), so the release
  action must not live there. Abandon on `lostpointercapture`, window blur (today only clears held
  keys, `:366`), `visibilitychange`, Esc (before `cancelSurvey`), right button (without `endDrag`'s
  cancel, `:290`).
- **Touch:** record the hit at `down` and release without `tapTime`. At slide-off set `last` to the
  finger's place, or `host.drag` jumps the map by the whole travel.
- **Survey strip under the drum:** ink, wash and the start bar (1.85 either side) lie on the bed; the
  first stake is 2 units on.
- **Draw order:** goal glow and motes are additive (renderOrder 8, 9).
- **Stake and ring under the seal:** filter in `guideStateFor`; hide `targetRing`.
- **Missing from `code:`:** `src/core/routePlanner.ts`, `src/core/earthworks.ts` (drum height) and
  the new drum, seal, press and mouse files.
- A changelog line and QA screenshot are due.

## Stages

1. **The new looks** (AC-25; `claude/cool-keller-sid9g0`): built. `CanalEndRing`
   (`src/view/canalEnd.ts`, studio `canal-end`, sheet approved by the owner as option L) and
   `WaxSeal` (`src/view/waxSeal.ts`, studio `seal`). The owner confirmed the seal's sheet in stage 4.
   There is no compass or drum; findings above about them are moot. `bankTop`
   (`src/core/bankTop.ts`) is the height the ring floats from (AC-34). Stage 3 wires the ring into
   `World` in place of `SurveyGuide.endRing`, and drops the survey ink's start bar, which crosses
   the ring.
2. **The scrap drains the canal, no opening hint** (AC-27 to AC-30;
   `claude/cool-keller-sid9g0-scrap`): finished. `Game.undo` closes an open weir; `undoLook` reads
   the water; `UndoButton.lift` and the hint are gone. Findings above about them are settled. The
   e2e test "undo-redo AC-11" fails on the branch below too, in a cloud container: the crew finishes
   before the click lands (for stage 5).
3. **The ring in the world, press and release** (AC-1, 10, 15, 21, 22, 31, 32;
   `claude/cool-keller-sid9g0-ring`): finished. `EndPress` (`src/ui/endPress.ts`) holds the press
   rules; `TouchInput` and `src/main.ts` each have one. `Game.canSurvey` says when a survey can
   start. The mouse hits the ring on a level plane at its resting height (`ringRest`), a finger by
   screen distance. `SurveyGuide.endRing` is gone. Stage 4: a mouse click away from the ring still
   approves on press, and a tap on the stake still approves by touch; the seal replaces both, and
   can reuse `EndPress`'s shape. AC-34 waits for stage 5's screenshots and a seeds 1 to 12 test.
4. **The seal in the world, mouse and touch** (AC-3, 11, 14, 18, 23, 24, 33;
   `claude/cool-keller-sid9g0-seal`): finished. The placed line lives in `Surveyor`
   (`Game.sealPoint`, `placeSurvey`, `placeSurveyAt`, `sameSpot`). `Press` (`src/ui/press.ts`,
   replacing `EndPress`) presses the ring or the seal. `src/main.ts` draws `WaxSeal` and keeps it
   where it lay once approved. A line ending on the ring cannot be placed. Fingerprint unchanged.
   Stage 5: README and panel help still describe click-to-approve; AC-19 and AC-26; a seeds 1 to
   12 test for AC-34.
5. **QA and e2e on phone and mouse** (AC-19, 26): not started.

## Code map

- `src/core/game.ts` `6669fa3fefed` phases, survey start and approve, undo, redo, weir
- `src/core/lockRun.ts` `e26524f8a32c` water and boat run, front distance
- `src/core/water.ts` `2d85bc34dc0b` weir states, front easing
- `src/core/boat.ts` `e953b3dd5eb1` boat's place in the lock
- `src/core/canal.ts` `f0108d15dd49` canal path and undo history
- `src/core/surveyor.ts` `ce8074406538` the line being laid, pick-up radius, approve
- `src/core/routePlanner.ts` `6d6d14861d87` plan status, gravity arc, flags, clearances
- `src/core/steering.ts` `633f8a8c39dd` gravity
- `src/core/lineJob.ts` `86fa8dd9d62b` clearing, digging and building of a line
- `src/core/site.ts` `ac094b847a12` connected to the dock
- `src/core/config.ts` `47a01e23d3cd` settings
- `src/core/mapgen.ts` `7e765e52e526` stub, dock connect distance
- `src/core/autoDig.ts` `424cbc31b272` scripted survey and dig
- `src/core/digCrew.ts` `3191d51ff94a` samples dug one at a time
- `src/core/lockGates.ts` `af2c41088183` lock gate geometry
- `src/core/narrows.ts` `440a679dbca7` open gates' reach
- `src/core/pound.ts` `9ba37c0c74df` ground shaped for the canal
- `src/core/earthworks.ts` `7c88147f040f` bed height, banks, cut reach
- `src/core/heightmap.ts` `3921c6056b0c` carved and original ground
- `src/core/towpath.ts` `59394c16c652` towpath cross-section
- `src/core/retaining.ts` `3133412c6d2c` holding walls
- `src/core/keepOut.ts` `f3cfd8f73162` wall rims
- `src/core/pathBridges.ts` `1374a774d5fd` path works planning
- `src/core/pathCrossings.ts` `eff2a1de38ce` where a bridge may stand
- `src/core/bridgeSpan.ts` `89b52632d166` bridge place and level
- `src/main.ts` `a339db94dfb2` mouse, pointer events and keys, undo button, hint, QA hook
- `index.html` `97a1bcd73934` the hint and screen elements
- `src/ui/touchInput.ts` `ccf762551559` touch planning
- `src/ui/undoButton.ts` `88b0d346f546` the undo scrap and its look
- `src/ui/panel.ts` `9596b779b021` tuning panel rows and help text
- `src/ui/keys.ts` `2fcd6b0c7401` key actions
- `src/view/surveyGuide.ts` `b3fbddff630f` end ring, target ring, stakes, dock mark and seal
- `src/view/guideState.ts` `0b2a467544fe` what the guide shows
- `src/view/inkTextures.ts` `aa66930efc62` wax seal and compass textures
- `src/view/world.ts` `fcf3c0b69848` views, lock and boat picking
- `src/view/structures.ts` `fa1a5cfdac2f` lock stonework, gates and nudge
- `src/view/goal.ts` `ea7209fedc5a` goal column at the dock
- `src/view/cameraRig.ts` `c858241c4c7a` camera limits
- `src/view/warmUp.ts` `c2c054c5d2d1` shader and texture warm-up
- `src/view/shadowPace.ts` `065dc5b1a81f` when shadows redraw
- `src/studio/subjects.ts` `4bc12a3d48b2` studio subjects, undo button with hint
- `src/bench/views.ts` `6be679f79b6a` the measured views
- `src/bench/page.ts` `b55fe959fe08` bench page styles
- `tests/game.test.ts` `5cd1ddeadd17` game rules tests
- `tests/touchInput.test.ts` `b2f609b0f18a` touch tests
- `tests/undoButton.test.ts` `1e4c762e006a` undo look tests
- `tests/surveyGuide.test.ts` `a54ed6385125` guide tests
- `tests/helpers.ts` `72c9cbc45c19` test game builders
- `e2e/sandbox.spec.ts` `0c36d44c87c5` end-to-end run
- `e2e/loading.spec.ts` `229a4d27bbff` loading tests that observe the hint
- `qa/playthrough.spec.ts` `47d3bfff4f3d` QA steps
- `README.md` `15915d45acef` player controls
- `docs/process/look-dev.md` `3f8c8c31e418` studio process
- `src/view/waxSeal.ts` `33eae697f55a` the seal
- `src/view/sealShape.ts` `60cfbea4ffea` seal and emblem shape
- `src/studio/survey.ts` `f4e980d621cd` compass and seal studio scenes
- `src/view/canalEnd.ts` `6237f1bee2a1` the canal end's ring
- `src/core/bankTop.ts` `322f1af35293` the banks' height at the canal end
- `src/ui/press.ts` `dc49f630e113` a press on the ring or the seal
