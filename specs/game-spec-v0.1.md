---
id: game-spec-v0.1
title: 'Canal Boat: Game Spec (v0.1 draft)'
status: draft
role: The original game spec that started the project. Kept as written; formatting only.
updated: 2026-12-20
---

# Canal Boat: Game Spec (v0.1 draft)

Draft for review. Items marked [Assumption] are my best guesses; mark up anything you disagree
with. Once reviewed, the build agent should implement every item, assumptions included, as written.

## 1. Pitch

A relaxed, zen game where you are a canal builder helping canal boats get from A to B. To do it,
you survey the land to find the best course for your canal, dig it, and then watch the water fill
it and the boats glide through.

## 2. Vibe and design pillars

**Relaxed.** There are no timers, no fail screens and no score pressure. A canal that doesn’t work
is a puzzle to adjust, never a punishment. [Assumption] Failure is always recoverable: you can
re-dig, fill in, and try again at no cost in level 1 and 2.

**Tactile.** Digging should feel physical: the terrain deforms smoothly under the cursor, soil
particles puff, and the sound crunches softly. Water should feel like it has weight and momentum.

**Readable.** The player should be able to reason about slope by looking. The game never explains
itself: there are no warnings, hints or numbers, and it teaches through its mechanics.

### Audio direction

- Ambient bed: a breeze moving over grass, with subtle variation (gusts rise and fall slowly).
  [Assumption]
- Digging: a soft, earthy crunch per dig stroke, with pitch and layering varying slightly so it
  never feels repetitive.
- Water filling: a gentle rising trickle and rush as the canal fills, which swells while the fill
  front advances.
- Working canal: a steady, soft lapping of water against the banks.
- Boats: wooden creaks and a low gliding hush as boats travel.
- All audio is synthesized with Web Audio, with no sample files, and starts after the first user
  click (browsers block autoplay audio). [Assumption]

### Visual direction [Assumption]

Soft, low-poly-meets-painterly: gentle gradients, warm daylight, a fixed sun, soft shadows, and
light fog on the horizon. Grass is a tinted terrain shader, not individual blades. Water is a
translucent, slightly animated surface with a subtle flow direction cue.

## 3. Core loop

1. **Survey:** Look around the terrain. From level 2 onwards, contour lines appear as ink over the
   land as you look around.
2. **Dig:** Drag across the dirt, outward from the lock at A toward B, and the terrain carves out
   along your path, leaving spoil piles beside the canal.
3. **Open the lock:** Click or tap the lock at A to open it, which lets water flow into the dry
   canal beyond. Tap it again to close it.
4. **Watch:** The result is computed instantly, then played back relaxed, with the camera following
   the water front, then the boat if water reaches B. Water stops at the first point where the
   canal climbs too high, and everything beyond it stays dry.
5. **Resolve:** If water reaches B, the boat leaves the lock, travels from A to B and the level is
   complete. If not, close the lock, adjust the canal and try again.

**Decided:** The game uses commit-then-flow. The water simulation runs only after you open the
lock, not live while you dig. Closing the lock drains the water, so you can re-dig at any time.

## 4. Terrain

- A heightmap grid, rendered as a Three.js mesh. [Assumption] 256 x 256 vertices at 0.5 units per
  vertex (a 128 x 128 unit world) for level 1, tunable per level.
- Each level is hand-tuned: a seed and terrain parameters, stored as data and adjusted by hand.
  Each level’s terrain is flattened along a hidden low route from A to B, so it is solvable by
  construction. A unit test per level flood-fills from A over ground below the lock’s water level
  plus the canal depth and asserts that B is reached. [Assumption]
- Point A (source) and point B (destination) are marked by distinct visible landmarks: a canal lock
  at A with a boat waiting inside it, and a mooring dock at B. Level data places a short, dry,
  pre-dug stub of canal just beyond the lock, and the canal must end in a small capture area at the
  dock’s mouth. The lock and dock ground is fixed and can’t be dug or built on.
- The terrain is deformable at runtime: digging lowers heights, and the mesh and normals update in
  real time, only in the touched area.

## 5. Digging mechanics

- **Input:** click (or touch) and drag across the dirt to dig. The soil peels away under your
  finger or cursor. The canal follows the cursor, snapped to the ground, and must begin at the end
  of the canal path, which starts at the stub beyond the lock at A. [Assumption] Mouse, trackpad
  and touch all work from the start; every interaction is a direct gesture on the world.
- **Canal path.** The canal is one unbranching path, stored as an ordered list of samples from A. A
  stroke can only start at the path’s current end and extends it; a stroke that starts anywhere
  else digs nothing. Undo shortens the path from its end.
- **Canal profile:** a fixed-width channel with sloped banks, with the bed lowered a fixed depth
  below the surrounding ground at each point along the path. [Assumption] Starting values, tuned in
  gameplay: width 3 units, depth 1 unit below the ground surface.
- **Bed slope:** because the bed follows the terrain at a constant depth, the canal’s slope matches
  the land’s slope along the path. The player’s real choice is the path, and the physics
  consequences follow from it.
- **Uphill digging is allowed.** That is the core risk of the game: water stops at the first point
  where the canal climbs to the lock’s level or above.

### Spoil piles

- **Spoil is decorative.** Every stretch of canal you dig leaves a soil pile beside it, on the side
  with more open ground and at least a fixed clearance from the channel, drawn as a bump on top of
  the ground. In levels 1 and 2 piles have no gameplay effect: they can’t be picked up, don’t block
  digging, and don’t change the contours or the water. Carrying and filling with spoil is a later
  mechanic. [Assumption]
- **Physical feel.** Piles appear with a soft slump and a puff of dust. [Assumption]

### Contour overlay and survey flags

- **Contour ink:** faint contour lines, drawn like ink on paper and laid lightly over the real
  terrain. They are the player’s main tool for finding a route: tight spacing means steep land,
  wide spacing means gentle land, and following one line keeps the canal level with the lock, which
  is the safe route.
- **When it shows:** any camera movement (orbit, pan, zoom), cursor movement over the terrain above
  a tunable threshold, so small desktop jitter does not bring the ink back, or action (digging,
  carrying, filling) fades the ink in quickly.
- **When it fades:** after about 4 seconds of stillness the ink slowly fades out over about 2
  seconds, leaving the natural terrain. [Assumption] Timings are tunable in config.
- **Source of the lines:** contours are drawn from the original land, with the canal trench and
  spoil piles left out so they don’t clutter the map. They are drawn in the terrain shader from a
  static ground-height texture, so there is no line geometry to rebuild. [Assumption]
- **Per-level tuning:** contour interval and ink opacity are level data, so later levels can use
  fainter or wider-spaced lines to raise the difficulty without any text.

## 6. Water model

### Approach

A fill-front model along the canal path, not a fluid simulation. When the lock opens, the game
computes in one step how far water reaches, then plays back a fill front that advances to that
point. It is cheap, stable and deterministic, and it delivers the intended behavior: water goes as
far as the level allows and stops at a crest.

### Representation

- When water is released, the canal path is sampled into N cells at fixed spacing (e.g. every 0.5
  units).
- Each cell holds its bed height z. Water depth is derived from it, not simulated.
- The lock’s water level H is the ground height at the lock. A cell is wet when H − z is above a
  small dryness threshold, and its drawn depth is H − z, capped at the canal depth so water never
  appears above the banks.

### Rules (v1)

1. **Source:** in v1 the water supply behind the lock at A is infinite, and nothing flows while the
   lock is closed. Opening the lock fills the canal outward from cell 0; closing it drains the
   canal back to dry over a few seconds. Limited water is a later mechanic.
2. **Reach:** water travels outward from the lock through every cell until it meets the first cell
   whose bed z is at or above H. Everything beyond that cell stays dry. This is computed once, when
   the lock opens.
3. **Flat level:** the water sits at one level, H, along the whole canal, so it does not run
   downhill and slope never speeds it up. A canal that stays level or falls fills completely; only
   a climb to H or above stops water.
4. **Uphill:** where the bed rises to H or above, water stops and the canal beyond that point stays
   dry. Overflow over the banks is not modeled in v1.
5. **Success condition:** water reaches the last cell of the canal, and that cell is inside the
   dock’s capture area at B.

### Tuning and visualization

- Constants (fill-front speed, drain time, dryness threshold, canal width and depth) live in a
  single config object.
- The water surface is rendered as a ribbon mesh following the canal, with depth setting its height
  and a slow animated texture scroll.

## 7. Boats

- The boat is visible from the start, waiting in the lock at A, and rides at the water surface as
  the canal fills. If water reaches B, the boat leaves the lock a short delay after the fill front
  and travels to B under its own power, at a steady pace unaffected by the fill speed. It never
  overtakes the front. If water does not reach B, the boat stays in the lock. [Assumption]
- The boat is a simple low-poly model with a slow bobbing animation.
- If the lock closes while the boat is under way, the boat fades out and reappears waiting in the
  lock at A. A boat only travels through wet cells.

## 8. Levels and progression

| Level | New concept                                    | Terrain                                                                         | Notes                                                       |
| ----- | ---------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1     | Dig A to B, the lock and the boat’s journey    | Dead flat with no obstacles, so every route is level and fills [Assumption]     | No failure mode                                             |
| 2     | Contour ink and the crest rule                 | Rolling hills, with one contour-following route at or below the lock’s level   | A straight dig over a crest stalls the water. Last level in v1 |

Each level is a data file: seed, terrain parameters, positions of A and B, the guaranteed low
route, the pre-dug stub, and the contour interval and ink opacity.

**Level 2 layout.** Wide, forgiving low ground between A and B, with exactly one hill on the
straight line between them. A straight dig over that hill fails, and any sensible route around it
works.

Scope for the first build: levels 1 and 2 only, with the level system structured so adding more is
a data change plus new mechanics.

## 9. Interaction and camera

- **Principle:** the world is the interface. Every action is a direct gesture on the dirt or the
  lock, and where a gesture begins decides what it does. There is no toolbar and no tool
  selection. It works with touch, mouse and trackpad.
- **Dig:** drag across dirt. The soil you remove forms a decorative spoil pile beside the canal,
  and a dig passes straight through existing piles.
- **Lock:** tap or click the lock to open it, and tap again to close it. Testing is started from
  the lock. [Assumption] While the lock is open and water is in the canal, digging, undo and redo
  are blocked, and a gentle nudge at the lock shows why. The player closes the lock with one tap,
  and the water drains in a few seconds, after which they work again.
- **Undo and redo:** two-finger tap undoes on touch, with redo as a small icon beside the menu icon
  (three-finger gestures collide with iOS system shortcuts); Z and Shift+Z on a keyboard. Undo
  covers every dig and is the only way to shorten the canal. There is no step limit, and history is
  stored as changes to the touched cells, not full snapshots. Lock toggles are not part of history.
  [Assumption]
- **Camera:** one finger or the left mouse button acts on the world. On touch, two fingers move the
  camera: drag to pan, pinch to zoom, twist to rotate. On desktop, right-drag orbits, Shift +
  right-drag or middle-drag pans, and the wheel zooms, including trackpad pinch (browsers send it
  as a Ctrl+wheel event). A browser cannot tell a trackpad scroll from a mouse wheel, so arrow keys
  also pan and Q / E rotate, as the trackpad fallback. The polar angle is limited so you can’t go
  below ground. [Assumption]

## 10. UI

Minimal, soft, and unobtrusive.

- **No toolbar.** Nothing sits over the world during play. The world itself is the interface.
- **Never stuck.** Nothing the player does can leave them in a position they can’t undo. History is
  unlimited, the lock can always be closed, and water always drains away.
- **No explanations.** No tutorials, warnings, messages or slope readouts: the game never explains
  itself.
- **Level title.** A title appears briefly at the start of each level, then fades out.
- **Completion.** A calm moment when the boat docks at B, followed by a soft “next level” prompt to
  tap. There are no scores or star ratings in v1. After the last level, the prompt leads back to
  level select.
- **Menu.** Volume, restart level and level select sit behind Esc or a small corner icon.
  [Assumption]
- **Lock marker.** A small marker at the screen edge points to the lock when it is off-screen.

## 11. Technical constraints

- **Stack:** Three.js with TypeScript, bundled with Vite. [Assumption]
- **Dependencies:** three only, plus a small noise library (or an inline simplex implementation). No
  physics engines.
- **Platform:** desktop browsers first (latest Chrome, Safari, Firefox), with mouse and trackpad
  input, targeting 60 fps on a typical laptop. Mobile follows once desktop is solid, targeting
  iPhone 16 and newer; the touch input in this spec is for that phase.
- **Structure:** separate modules for terrain, digging, water simulation, rendering, audio, levels
  and UI, so the water model can be tested in isolation.
- **Hosting:** runs locally with `npm run dev`; a static build with `npm run build`.
- **Rendering approach:** terrain heights live in a CPU grid, and only the changed area is
  re-uploaded to the GPU after an edit. Contour lines are drawn in the terrain shader from a static
  ground-height texture. The canal is dug into the same height grid with sloped banks, not laid on
  top as a separate mesh. The look of the water is left open until it can be seen running.
- **Data model:** terrain is three layers: the fixed ground surface (the original land), the canal
  bed (a depth per cell, only where dug) and decorative spoil piles drawn as bumps on top. The
  canal is one ordered path of samples from A.
- **Tooling:** strict TypeScript, ESLint, Prettier and Vitest, with Node and Vite versions pinned in
  the repo. Dev tooling such as Playwright is separate from the runtime dependencies above.
- **Units and config:** 1 unit is 1 metre, and every tunable value lives in the single config
  object.
- **Unit tests:** every logic module has unit tests: terrain edits, the canal path, the water reach
  function (a pure function), undo history, and a solvability test per level.
- **Definition of done:** type-check, lint, unit tests and build all pass. An automated end-to-end
  script plays level 1 to completion (dig from the lock to the dock, open the lock, boat docks).
  Screenshots of core gameplay are saved as acceptance evidence: the starting terrain, mid-dig,
  water filling the canal, the boat at the dock, and level 2 with contour ink visible.

## 12. Acceptance criteria

1. The terrain renders as rolling, gently shaded land with a visible lock at A and a dock at B. On
   level 2, contour ink fades in with camera movement or action and fades out after a few seconds
   of stillness.
2. Dragging across the terrain carves a canal that follows the cursor, with soft banks, and plays a
   dig sound, with no toolbar or tool selection needed, and leaves spoil piles beside the canal.
3. Opening the lock on a canal that never climbs to the lock’s level or above makes the water
   visibly advance along it and reach B.
4. Opening the lock on a canal that climbs to the lock’s level or above leaves the section beyond
   the crest visibly dry.
5. The boat waits visibly in the lock at A and rises with the water level. If water reaches B, the
   boat follows the water front after a short delay and reaches the dock. If the lock closes
   mid-run, the boat fades out and reappears in the lock. The level complete screen appears when
   the boat docks.
6. Undo and redo work without limit, closing the lock drains the water, and the player can try
   again without reloading.
7. Ambient wind, dig, water and boat audio play, and start only after the first user interaction.
8. Level 2 is solvable, and an obviously straight-line route over a hill fails.
9. The game holds a steady 60 fps on a mid-range laptop at level 1 and 2.

## 13. Out of scope for v1

Cuttings and variable canal depth, embankments, tunnels, bridges, carrying and filling with spoil,
costs, save and load, rain and erosion, water spilling over banks, visible pooling in dips,
advanced water shaders, music, multiple boat types, and accessibility options beyond keyboard
shortcuts.

## 14. Suggested build order

1. Terrain mesh, lighting, camera controls and gesture routing.
2. Digging: the canal path, terrain deformation, decorative spoil piles and undo.
3. The lock, the fill-front water model and water rendering. Check that a level route fills and
   that a route climbing to the lock’s level stops at the crest.
4. Boat, win condition, level data format and level 1.
5. Contour overlay and level 2.
6. Audio and visual polish.
