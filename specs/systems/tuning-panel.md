---
id: tuning-panel
title: Tuning panel
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code: [src/ui/panel.ts, src/core/config.ts, src/main.ts]
tests: [tests/panel.test.ts, tests/config.test.ts]
---

# Tuning panel

## Goal

A developer tool for tuning feel live: every tunable value can be changed while playing and copied
out to become the new defaults.

## Behaviour

- Backtick opens and closes the panel; Esc closes it when no survey is in progress.
- Every value in the single config object (`src/core/config.ts`) has a control, grouped as Canal,
  Water, Boat, Survey, Contours, Look, Camera, Nature, Village path and Map: sliders for numbers,
  checkboxes for switches, a select for the input mode.
- Buttons: **Regenerate map**, **Random seed**, **Copy config** (all values as JSON) and **Reset**
  (back to the defaults).
- Changes apply live and are saved in local storage, so they survive a reload. Only known keys of
  the right type are loaded; corrupt storage is ignored.
- An FPS readout shows in the top right when `map.showFps` is on. It counts real frames per
  second, however slow the frames are.

## Acceptance criteria

- [ ] AC-1: Every control points at a real config value of the matching type, and every tunable
      value has a control. (check: `tests/panel.test.ts`)
- [ ] AC-2: Every default lies inside its slider range. (check: `tests/panel.test.ts` › "keeps each
      default inside its slider range")
- [ ] AC-3: Config merges known keys of the right type, persists, notifies listeners, resets and
      survives corrupt storage. (check: `tests/config.test.ts`)

## Tuning

Everything in `src/core/config.ts`.

## Out of scope

- Shipping the panel to players.

## Open questions

- Should the panel be hidden or removed in a non-alpha build?
