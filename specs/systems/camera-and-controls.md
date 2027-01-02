---
id: camera-and-controls
title: Camera and controls
status: built
owner:
updated: 2027-01-02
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
- **Touch:** while the canal end is held, one finger plans the canal (see [survey](survey.md));
  otherwise a one-finger drag pans the map, as phone players expect. Two fingers always move the
  camera: dragging pans, pinching zooms and twisting rotates. The land under the fingers stays under them
  as they pan and pinch, and the view turns by the angle the fingers turn, so no speed setting is
  needed. The tilt stays where it is. A two-finger touch never starts, approves or re-aims a
  survey. There is no hover shimmer on touch.
- **Keys:** arrow keys pan along the view direction, Q and E rotate, Space toggles the weir, Z and
  Shift+Z undo and redo, Esc cancels, and backtick opens the tuning panel.
- The camera never goes below the horizon, keeps its zoom within limits, and keeps its target on
  the map.
- **Following:** the camera follows the crew, the clearing and the masons while they work, and the
  water front and boat from when the weir opens until the water has drained after it closes.
  Zooming, orbiting and rotating keep following, so the player can look around the boat. Panning
  stops it until the next work starts or the weir next opens. On touch, pinching and twisting keep
  following and a one- or two-finger pan stops it, in the same way.
- **By itself:** during the [opening](opening.md) the camera moves by itself and takes no input. As the
  first survey is turned on after it, the camera comes down to the gameplay view, unless the player
  moves the camera or opens the weir, which cancels that for good.
- **Hover:** the weir, boat, dock and village each shimmer faintly when hovered, one at a time.
  The lock and boat show a pointer cursor.

## Acceptance criteria

- [x] AC-1: The camera never goes below the horizon, keeps its zoom in limits and its target on the
      map. (check: `tests/cameraRig.test.ts` › "CameraRig" tests)
- [x] AC-2: Zoom, orbit and rotate keep following; panning stops it. (check:
      `tests/cameraRig.test.ts` › "CameraRig following" tests)
- [x] AC-3: Pinch always zooms; trackpad scroll pans and orbits with Option; the mouse wheel zooms;
      auto mode follows the detected device. (check: `tests/wheel.test.ts`)
- [x] AC-4: Keys map to weir, undo, redo, panel and cancel, and Space does not repeat. (check:
      `tests/keys.test.ts`)
- [x] AC-5: Clicking the lock or the boat toggles the weir; empty ground is a miss; a faded-out boat
      is ignored. (check: `tests/world.test.ts` › "World" tests)
- [x] AC-6: Hover shimmer picks the right object and fades in and out. (check:
      `tests/world.test.ts` › "knows whether the cursor is over…", "shimmers the weir, the boat…";
      `tests/shimmer.test.ts`)
- [x] AC-7: On touch, a two-finger drag pans with the land staying under the fingers, a pinch zooms
      about the fingers, and a twist rotates by the fingers' angle, all within the limits of AC-1.
      (check: `tests/touchCamera.test.ts` › "camera-and-controls AC-7: …";
      `tests/touchInput.test.ts` › "camera-and-controls AC-7: two fingers pan once…";
      `e2e/sandbox.spec.ts` › "camera-and-controls AC-7, AC-10: …")
- [x] AC-8: On touch, pinching and twisting keep following and a one- or two-finger pan stops it.
      (check: `tests/touchCamera.test.ts` › "camera-and-controls AC-8: pinching and twisting keep
      following; a pan stops it")
- [x] AC-9: A two-finger touch never starts, approves or re-aims a survey, and digs nothing. (check:
      `tests/touchInput.test.ts` › "camera-and-controls AC-9: a two-finger touch never starts,
      approves or re-aims a survey")
- [x] AC-10: On touch, while the canal end is not held, a one-finger drag pans the map with the land
      staying under the finger, and starts no survey; while it is held, one finger aims instead.
      (check: `tests/touchCamera.test.ts` › "camera-and-controls AC-10: …";
      `tests/touchInput.test.ts` › "camera-and-controls AC-10: …" (both))

## Tuning

`camera.orbitSpeed`, `panSpeed`, `zoomSpeed`, `minZoom`, `maxZoom`, `inputMode` (auto, trackpad,
mouse). Touch gestures follow the fingers directly and add no settings.

## Out of scope

- Tilting the camera on touch.
- Redesigning the weir for touch (a tap toggles it as a click does; see survey AC-20), and hover
  on touch.
- The tuning panel on touch.

## Decisions

- 2026-12-20: The opening controls hint stays for now. It goes against the "no explanations"
  pillar and is to be replaced by something that is not on-screen text, still to be designed.
- 2026-12-31: The hint is removed; the canal end's ring is the only prompt ([survey](survey.md)).
- 2026-12-21: Following comes from what is under way (`Game.focus`): it starts when something
  starts and stops when it is over. Closing the weir no longer stops it at once: the camera
  stays with the water and the boat until the water has drained.
- 2026-12-23: Touch camera: two-finger drag pans, pinch zooms, twist rotates, each following the
  fingers directly. Built with touch surveying (survey AC-10 to AC-19).
- 2026-12-23: On touch, a one-finger drag pans while the canal end is not held. No tilt on touch.

## Open questions

- The original spec's off-screen lock marker and Esc menu (volume, restart, level select) are not
  built.
