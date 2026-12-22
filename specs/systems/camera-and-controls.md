---
id: camera-and-controls
title: Camera and controls
status: draft
owner:
updated: 2026-12-23
baseline: 0.0.13-alpha
code: [src/view/cameraRig.ts, src/ui/wheel.ts, src/ui/keys.ts, src/main.ts, src/view/world.ts]
tests: [tests/cameraRig.test.ts, tests/wheel.test.ts, tests/keys.test.ts, tests/world.test.ts]
---

# Camera and controls

## Goal

The world is the interface: every action is a direct gesture on the land, the lock or the boat,
and the camera is easy to move on both trackpad and mouse.

## Behaviour

- **Left click** acts on the world: the canal end starts a survey, a second click approves it, and
  the lock or boat toggles the weir. Right-click or Esc cancels a survey. There is no toolbar and no
  tool selection; the one exception is the quiet parchment undo button (see
  [undo-redo](undo-redo.md)).
- **Trackpad:** two-finger scroll pans, Option + scroll orbits, pinch zooms.
- **Mouse:** the wheel zooms; right-drag (or Option/Ctrl + left-drag) orbits; Shift + right-drag or
  middle-drag pans.
- Scroll input is classed as mouse or trackpad automatically (whole notches of 50 or more read as a
  mouse wheel), remembered for unclear events, and can be forced in the tuning panel.
- **Keys:** arrow keys pan along the view direction, Q and E rotate, Space toggles the weir, Z and
  Shift+Z undo and redo, Esc cancels, and backtick opens the tuning panel.
- The camera never goes below the horizon, keeps its zoom within limits, and keeps its target on
  the map.
- **Following:** the camera follows the crew, the clearing and the masons while they work, and the
  water front and boat from when the weir opens until the water has drained after it closes.
  Zooming, orbiting and rotating keep following, so the player can look around the boat. Panning
  stops it until the next work starts or the weir next opens.
- **Hover:** the weir, boat, dock and village each shimmer faintly when hovered, one at a time.
  The lock and boat show a pointer cursor.
- On first load a short hint explains the controls, then fades after about 9 seconds.

## Acceptance criteria

- [ ] AC-1: The camera never goes below the horizon, keeps its zoom in limits and its target on the
      map. (check: `tests/cameraRig.test.ts` › "CameraRig" tests)
- [ ] AC-2: Zoom, orbit and rotate keep following; panning stops it. (check:
      `tests/cameraRig.test.ts` › "CameraRig following" tests)
- [ ] AC-3: Pinch always zooms; trackpad scroll pans and orbits with Option; the mouse wheel zooms;
      auto mode follows the detected device. (check: `tests/wheel.test.ts`)
- [ ] AC-4: Keys map to weir, undo, redo, panel and cancel, and Space does not repeat. (check:
      `tests/keys.test.ts`)
- [ ] AC-5: Clicking the lock or the boat toggles the weir; empty ground is a miss; a faded-out boat
      is ignored. (check: `tests/world.test.ts` › "World" tests)
- [ ] AC-6: Hover shimmer picks the right object and fades in and out. (check:
      `tests/world.test.ts` › "knows whether the cursor is over…", "shimmers the weir, the boat…";
      `tests/shimmer.test.ts`)

## Tuning

`camera.orbitSpeed`, `panSpeed`, `zoomSpeed`, `minZoom`, `maxZoom`, `inputMode` (auto, trackpad,
mouse).

## Out of scope

- Touch input (the original spec's mobile phase).

## Decisions

- 2026-12-20: The opening controls hint stays for now. It goes against the "no explanations"
  pillar and is to be replaced by something that is not on-screen text, still to be designed.
- 2026-12-21: Following comes from what is under way (`Game.focus`): it starts when something
  starts and stops when it is over. Closing the weir no longer stops it at once: the camera
  stays with the water and the boat until the water has drained.

## Open questions

- What replaces the opening hint?
- The original spec's off-screen lock marker and Esc menu (volume, restart, level select) are not
  built.
