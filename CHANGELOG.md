# Changelog

All versions were developed in a single session on 2026-12-20 and are listed oldest first. Test counts are the unit tests passing at that release.

## 0.0.1-alpha: First playable sandbox

Unit tests: 96.

- New Vite + TypeScript + Three.js project with strict TypeScript, ESLint, Prettier and Vitest.
- Seeded 256x256 terrain with rolling hills, a flat pad at the lock, a dock, and a hill that blocks a straight dig. The map has a guaranteed forgiving route around the hill.
- Terrain drawn from a CPU height grid with only the changed rows re-uploaded. Contour lines are drawn in the terrain shader and fade in on activity.
- Dig by dragging from the end of the canal. Fixed-profile canal with sloped banks, decorative spoil piles, unlimited undo and redo (Z, Shift+Z).
- Water as a pure reach function: it runs from the lock until the bed climbs to the lock's level. A fill front is played back, and the canal drains when the lock closes.
- Click the lock to open and close it. The boat follows the fill front and stops at the last wet cell.
- Orbit camera, a live tuning panel (backtick) with Copy config, synthesized audio, and a Playwright end-to-end script (not run in the build environment).
- 96 unit tests, including full simulated runs on 12 seeds.

## 0.0.2-alpha: Fix invisible water and camera follow

Unit tests: 101.

- Fixed the water ribbon's triangle winding, which made it invisible from above.
- Zooming no longer cancels camera following, since trackpads send wheel events constantly.
- Increased shadow bias to reduce acne on flat ground.
- Added tests that the water faces up and that zoom keeps following.

## 0.0.3-alpha: Round water cap at the canal end

Unit tests: 103.

- A semicircular cap on the leading edge of the water so it fills the rounded end of the trench.
- On-screen hint now says Z undoes.

## 0.0.4-alpha: Always-full lock, supply canal, clickable boat

Unit tests: 116.

- The lock chamber is carved into the ground and always full of water, with the boat floating in it.
- A supply canal runs from the map edge to the back of the lock, always full, flowing toward the lock.
- Clicking the boat now opens and closes the lock like the lock does. A pointer cursor shows over both.
- Spoil piles and digging keep clear of the supply canal.

## 0.0.5-alpha: Minimum turn radius and trackpad camera

Unit tests: 129.

- The canal can't turn tighter than a set radius (default 5), which fixed the folded water ribbon on tight bends.
- Trackpad: two-finger scroll pans, Option+scroll orbits, pinch zooms. Mouse: wheel zooms. A Scroll input setting (auto, trackpad, mouse).
- Orbiting and rotating no longer stop camera following. Panning does.

## 0.0.6-alpha: Dig guide overlay

Unit tests: 144.

- A road-planner style guide: a ring on the canal end, a ghost of what a drag will dig, and red turning circles when the cursor is out of reach.

## 0.0.7-alpha: Boat stops in deep water

Unit tests: 150.

- When the water is stopped by a crest, the boat stops short so its bow is still in deep water. New Boat settings: Bow length and Deep enough.

## 0.0.8-alpha: Outflow canal and 1700s stone and timber

Unit tests: 170.

- A dry canal runs from the dock off the map edge. When the dug canal joins the dock, the water runs through it.
- The boat moors at the dock rather than sailing off.
- Stone-lined banks with coping along the supply and outflow canals, stone arch bridges, and a stone quay with iron bollards, lamps and timber fenders.
- The lock rebuilt in timber with iron-strapped gates and balance beams.

## 0.0.9-alpha: Survey, approve, dig

Unit tests: 189.

- Digging replaced: click the ringed canal end to lay a survey line of flags, click again to approve, and the crew digs along it. Flags disappear as the canal reaches them.
- The dock is a snap point. Aiming near it snaps the line onto it. Joining the canal to the dock completes it.
- Undo removes a whole approved line. The camera follows the crew.

## 0.0.10-alpha: Survey ink overlay

Unit tests: 197.

- The survey overlay restyled as 1700s survey ink on parchment: inked banks, a dashed centre line, chain ticks, stakes with paper tags, compass-arc turning circles, and a compass rose at the dock that is sealed in wax when the canal is joined.
- Gameplay logic unchanged.

## 0.0.11-alpha: Village, shimmering goal, people

Unit tests: 249.

- A seeded timber-framed English village (houses, an inn, cottages, a church, a well, trees) on flat ground, kept clear of the guaranteed route.
- The canal cannot pass through the village.
- A shimmering column of light, glow and sparkles at the dock. Six people wait on the quay and cheer when the boat docks. Villagers stand on the green.
- Flags are taken up before the crew reaches them, so none drop into the canal.

## 0.0.12-alpha: Weir sound, arrival, walls, gravity, shimmer

Unit tests: 344.

- Space opens and closes the weir. The weir has its own sound: a ratchet, timber groan, chain rattle and knock.
- Arrival: the boat moors at the quay, three passengers walk ashore, the canal is marked complete with a caption and chime, then the boat leaves the map.
- Retaining walls: after digging, masons raise stone walls on banks where the water would float. The water stops at the wall face. Undo removes them.
- Survey gravity: lines near the tightest turn are pulled onto it, with no pull near straight ahead. Tunable. Faint turning circles show as a guide.
- A light edge shimmer on hover for the weir and boat, the dock and the village. The terrain no longer casts shadows on itself, which put dark patches on flat ground.
- Tuning panel gains a Survey group: marker size, snap radii, flag spacing, gravity settings.

## 0.0.13-alpha: Woods, wildflowers, clearing; gate and stone fixes

Unit tests: 400.

- Woodland across the map from the seed, sparse on flats and dense on slopes and hills, drawn like the village trees. About 360 trees on a typical map.
- Wildflower patches from the seed.
- Clearing: when a line is approved, trees and flowers in the way are cleared first, at the same time. Trees shake, fall away from the canal and fade. Flowers wilt, brown and vanish. Undo grows them back.
- Fixed the dry strip between the open gates and the canal start.
- Water now stops at the stone lining on the supply and outflow canals. The stone runs to the bridges and the map edge.
- New Nature settings: tree and flower density, chopping and wilting time.
- Test timeout raised to 30 seconds, so the slower map-building tests do not fail on a busy machine.

## Unreleased

Changes on main since 0.0.13-alpha, moved under a version heading at the next release. A new gameplay mechanic gets its QA playthrough screenshot in `docs/changelog/`.

- Village path: a 1700s footpath runs from one map edge through the village green to another, following the contours, and crosses the canal's likely line square near the lock and the dock.
- Path bridges: where a dug line crosses the path, the masons build a stone arch bridge at right angles to the canal, in the same pass as the retaining walls, and the path is re-routed over it. Undo and redo take the bridges and the re-route with the line. The water and the boat pass under them.
- Survey preview of path works: while a survey line is aimed across the path, each bridge it would need stands across the line as an inked paper drawing of the arch, cut out and folded into a zig-zag, with any re-routed path as an inked paper strip on the ground. They go when the survey is approved or cancelled. New setting: `survey.previewEvery`.

  ![Survey line aimed across the village path, with a folded paper cut-out of the bridge standing across it and the re-routed path](docs/changelog/village-path-survey-preview.jpg)

- Surveyed trees: while a survey line is aimed, every tree it would fell, in the canal's cut, under a bridge it needs or on a re-routed stretch of path, stands as a 1700s surveyor's ink drawing of a tree on cut-out parchment in place of the 3D tree. Trees go back to 3D as the line moves away. On approval, the trees and flowers in the way of the bridges and re-routes fall with the rest, before digging. Re-routed path now goes through woods instead of round them. New settings: `nature.treeClear`, `nature.flowerClear`.

  ![Survey line aimed out from the lock, with a tree in its way drawn as a paper surveyor's tree](docs/changelog/surveyed-trees.jpg)

- The game is now called **Navigation**, a zen canal-building puzzle set in Britain's Canal Mania of the 1790s. The browser tab shows the new name.
- A logo for Navigation, an engraved seal of a humpbacked bridge over the canal, and a favicon drawn from it for the browser tab.
- Surveyed flowers: while a survey line is aimed, every wildflower it would clear stands as a small ink drawing of itself, with a pale wash of its own colour, on cut-out parchment at its true size, in place of the 3D flower. Flowers go back to 3D as the line moves away.

  ![Survey line aimed near the lock, with the flowers in its way drawn as small paper flowers washed in their colours, beside a paper tree](docs/changelog/surveyed-flowers.jpg)

- Flowers no longer hold up the digging: when a line crosses only flowers, the crew starts at once while they wilt, and a flower still wilting disappears as the cut reaches it. Trees still have to come down first, and the flowers wilt and die meanwhile.
- Re-routed path is built, and the old line stays as a scar: where a dug line re-routes the village path, the new stretch is laid from each end where it leaves the old line, growing along its route from when the masons begin the line until it meets its bridge as the bridge finishes rising. Meanwhile the old line fades to a faint scar of worn ground that stays in the landscape. Undo removes the scar with the re-route. New setting: `path.scarStrength`.

  ![Seed 7's canal by the dock, with the village path re-routed over its stone bridge and the old line left beside it as a faint scar](docs/changelog/path-scar.jpg)

- Grass: tufts of grass grow over all the open land, thick on the flat and thinning to none on steep bare faces, among the trees and wildflowers. They are never on the village path or its scars. Where the crew digs, or a wall, bridge or re-routed path appears, the grass there goes as the ground changes; undo brings it back. Far from the camera the tufts thin out. New settings: `nature.grassDensity`, `grassSlope`, `grassSize`, `grassNear`, `grassFar`.

  ![Seed 7 as the crew starts a line from the lock, with grass over the land and none on the village path](docs/changelog/grass-tufts.jpg)

- Undo during a survey now only cancels the survey: the canal already dug stays. Press Z again to take back the last line.

- Undo button: a small scrap of parchment with an inked arrow curling back on itself sits in the bottom-left corner whenever there is something to undo. Clicking it does what Z does, with a low wooden tap. While undo has to wait (water in the canal, or the crew and masons at work) it fades to a faint ghost; hovered, its ink darkens and the paper warms. New settings: `ui.undoFade`, `ui.undoDim`.

  ![Seed 7 after the first line is dug, with the parchment undo button in the bottom-left corner](docs/changelog/undo-button.jpg)

- The supply and outflow canals no longer have arch bridges: nothing crossed them, so their stone lining now runs unbroken and open to the sky from the lock and the dock to the map edge. The only bridges are the ones the masons build where your canal crosses the village path. The tuning panel's bridge settings are now labelled as path bridges.

  ![Seed 7 with the canal open: the outflow runs from the quay to the map edge with no bridge, and the masons' bridge carries the village path over the dug canal](docs/changelog/open-outflow.jpg)

- Touch screens: tap the canal end to pick it up, then slide a finger to aim the survey line (its target held a little above the fingertip, so the finger never hides it) or tap to put the target where you tap. Tap the wax seal to dig the line, or tap the canal end again to put it down. While the end is held, the land the line can reach is washed in parchment, bounded by the inked turning circles. One finger pans the map while the end is not held; two fingers pan, pinch to zoom and twist to turn the view. A tap on the lock or boat works the weir. Mouse and trackpad play is unchanged. New settings: `survey.touchSnap`, `touchLift`, `tapTime`, `tapMove`, `reachWash`, `reachFade`.

  ![Seed 7 on a phone, the canal end held: the land ahead washed in parchment between the inked turning circles, with a short survey line ahead of the end](docs/changelog/touch-survey-held.jpg)

- Clearer air and livelier clouds: the haze is half as thick, so far-off land shows more clearly, and the patches of cloud shade are smaller and a little darker. Settings you have saved in the tuning panel still win until you press **Reset**.

- Level water: the canal now keeps the lock's level from end to end, whether filling, full or draining. Where the land dips, the crew banks the canal up on an embankment of bare earth, and where it rises a little, they cut it through, so the water runs on. The canal's bed and banks are always bare earth, whatever land they cross. A line over too deep a drop is blocked, in ochre, and over land too high to cut the bed still climbs and the water stops short. Embankments replace the retaining walls on low banks. New settings: `canal.maxEmbankment`, `maxCutting`, `embankTop`, `embankRun`; `canal.wallTolerance` is gone.

  ![Seed 7 with the lock open: level water runs from the lock under the masons' bridge, held by low banks of bare earth where the ground dips](docs/changelog/level-water.jpg)

- Hachures in the survey: where a line would be banked up or cut through, short ink strokes run down the slopes beside it, as old surveyors drew them, so you see how much land the works will take before you approve. Trees and flowers are now drawn on paper, and cleared, as far as those slopes reach. Where a slope would run into a house or another canal, the masons hold it back with a small stone wall.

  ![Seed 7 with a survey line aimed across the village path: fine ink strokes run down the slopes either side of the line, beside a paper tree and the paper bridge](docs/changelog/survey-hachures.jpg)

- The village path meets the canal's new slopes: earth ramps carry it up to a bridge over low ground, no steeper than the path itself where there is room, and a bridge over a cutting reaches from edge to edge. A path that a slope would cover is moved clear of it, or held behind a small stone wall where there is no way round. The survey shows all of it before you approve, and working out bridges and re-routes is quicker.

  ![Seed 3 with the lock open: a bridge over a filled canal on low ground, with a ramp of bare earth carrying the village path up to its far end](docs/changelog/path-ramps.jpg)

- Loading screen: while the game loads you see a parchment page with "Loading..." in ink, from the moment the page opens. It fades to the opening view once the land has been drawn. Clicks and keys made while it shows are ignored, and the opening hint has its full time after it. New setting: `look.loadingFade`.

  ![A plain parchment page with the word Loading... in ink at its centre](docs/changelog/loading-screen.jpg)

- A painted countryside: the land, trees, wildflowers, grass, water and sky are now coloured and brushed after Constable's landscapes, in sunny daylight. Trees come in three kinds, with willows and poplars on low ground and oaks on the slopes, and cloud shade drifts slowly over the land. The survey's parchment and ink are unchanged. Settings you have saved in the tuning panel still win until you press **Reset**.

  ![Seed 7's opening view: painted grassland with oaks, poplars and willows round the lock and village, under patches of cloud shade](docs/changelog/painted-look.jpg)

- No more dark, jagged patches on the level ground round the lock, dock and village: contour ink had filled ground lying exactly at a contour's height. Contours are now always lines, and run right round the level ground.

- Canal water is now a dark brown-green, as in Constable's rivers, instead of blue-grey. The sky shows on it more and more as you look along it from low down. New setting: `look.waterSky`.

  ![Seed 7 with the canal open: dark brown-green water running past the dock, with the boat on it](docs/changelog/canal-water.jpg)

- Survey sheet: the map is now a model on the surveyor's desk. Past its edges, where there was empty sky, parchment carries the country beyond in flat ink (contours, woods, and the canals and path running on), and the model has a cut face of earth and a faint ink line round its top. The haze is lighter. New `sheet.*` settings.

  ![The village and the outflow canal at the edge of the model, with the survey sheet carrying the country on beyond it](docs/changelog/survey-backdrop.jpg)

- The crew no longer throws up heaps of spoil beside the canal: the land past the works stays as it was, with its grass. The `canal.spoilClearance` setting has gone.

- A towpath: the crew now builds a muddy, stony track along one bank of your canal, on the same side as the dock's quay, with the digging. It is level above the water, so cuttings are wider and embankments broader on that side, and the village path keeps clear of it. New settings under **Towpath**.

  ![Seed 7 with the lock open: the towpath runs along the left bank of the full canal and under a path bridge](docs/changelog/towpath.jpg)

- The towpath runs up to the dock's quay, and the boat now moors against the quay instead of shifting away from it.

  ![The towpath meeting the quay, with the crowd waiting on it](docs/changelog/towpath-dock.jpg)

- A canal now needs room for itself: a line that would run too close to another canal, or squeeze past a house or the lock with no room for the towpath, is blocked in ochre. Where there is only just room, the towpath narrows.

- Bridges are new: low humpbacks of brick or stone, one material to a map. The lane climbs over a
  single arch from earth ramps, and the canal and towpath narrow to pass under it. The masons build
  each in three beats: frame, arch, hump.

  ![A bridge going up: timber frame, arch ring, then walls, lane and ramps](docs/changelog/bridge-building.gif)

  ![Seed 7 with the lock open: a stone humpback bridge over the canal, the village path climbing over it](docs/changelog/bridges.jpg)

- The survey's paper bridge now shows the bridge you will get: its size, its arch, and brick or
  stone, with both wings folded towards you.

  ![A survey line aimed across the village path, with the paper bridge standing where it will be built](docs/changelog/bridge-survey.jpg)

- The boat is now a horse-drawn canal boat of the 1790s: a long tarred hull, a cargo hold under a
  canvas cloth, a plank cabin, a rudder with a long tiller and a towing mast. Nobody rides it or
  comes ashore. It is 9 long and 1.6 wide.

  ![The new cargo boat in the game](docs/changelog/cargo-boat.jpg)

- The boat no longer moors. It glides past the quay while the dock cheers, and fades away along the
  outflow before the edge of the map. Where your canal meets the outflow at an angle, it swings wide
  round the corner.

  ![The boat passing the quay as the crowd cheers](docs/changelog/boat-quay.jpg)

- The game does much less work to draw each frame, so it runs more smoothly, above all on a phone. It
  looks the same.
- Digging and building run far more smoothly on a phone, and the long pause as a bridge is begun is
  mostly gone.
- The boat now turns as one steered from its stern does: about a point near its front, so the bow
  leads into a bend and the stern swings out wide behind. Near a bridge or the lock gates it swings
  less, to get through.
- The rudder steers the boat: it goes over just before each bend, further for a sharper one, and
  eases back on the straight. Zoom in to see the tiller move.

  ![The boat taking a sharp bend with its rudder over](docs/changelog/boat-rudder.jpg)

- The boat has a little weathered paint: a red oxide rim on its cabin roof and an ochre band on its
  tiller. Its rudder is darker where the water wets it.
- The boat now marks the water: a band of shade round its hull, a faint wake from either side of the
  rudder, a small ripple at the bow and stirred water with glints behind. A little after it passes,
  slow swells rise and fall against both banks, and under bridges against the towpath. New settings:
  `boat.wake`, `wakeLength`, `wakeLinger`, `waterline`.

  ![The boat under way, with its wake on the water](docs/changelog/boat-wake.jpg)

- The undo scrap (and Z) now also closes the weir, draining the canal. The opening controls hint is gone.
- The canal end is now a brass ring floating in a golden glow. Press and release it to start a
  survey: it sinks and turns to ink. Press it again to cancel; slide off before letting go to
  back out.

  ![The brass ring floating at the canal end](docs/changelog/canal-end-ring.jpg)

- A click or a lifted finger now places the survey line, and a blank wax seal appears at its end.
  Press it, or click the same spot again, to approve: it takes a spade-and-pick stamp and fades.

  ![The wax seal at the end of a placed line, on a phone](docs/changelog/wax-seal.jpg)

- Holding the wax seal shows its spade-and-pick stamp. On release the wax sinks away, the crew starts
  digging once it has gone, and it leaves the stamp printed in the dirt until
  the diggers cut into it.
- The survey line and its washes now fade away with the wax seal instead of vanishing at once.
- The game now waits at a start menu once it has loaded: "Start game" on a slip of paper under a red
  wax seal. Press either and the wax sinks into the page, leaving its print.

  ![The start menu](docs/changelog/start-menu.jpg)

- It then opens with a short film: a laden boat comes in to the shut lock and bumps its gates
  with a soft thud, and the camera makes one slow rise over the dry cut to show the hill and the
  dock's light beyond. A golden glint drifts down from the light, draws a stroke of survey ink on the
  grass, and lights the ring where you begin. The camera comes down to the land as you start your first survey. The usual sounds
  start as play begins. Any press, tap or key skips it. New settings: the `opening` group; `opening.play` turns it off.

  ![The wide view at the end of the opening](docs/changelog/opening-wide-view.jpg)

  ![The glint drawing its stroke of ink, on a phone](docs/changelog/opening-glint.jpg)
