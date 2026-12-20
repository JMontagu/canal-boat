---
id: boat-and-completion
title: Boat and completion
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code:
  [
    src/core/boat.ts,
    src/core/water.ts,
    src/core/game.ts,
    src/view/world.ts,
    src/view/goal.ts,
    src/view/people.ts,
  ]
tests:
  [
    tests/boat.test.ts,
    tests/water.test.ts,
    tests/game.test.ts,
    tests/world.test.ts,
    tests/goal.test.ts,
  ]
---

# Boat and completion

## Goal

The boat's journey is the payoff: it follows the water, and reaching the dock is the calm moment
of success.

## Behaviour

- The boat waits in the always-full lock from the start, floating on the lock water, with three
  passengers on deck. Clicking the boat counts as clicking the weir.
- When the weir opens, the boat sets off a delay after the fill front, at its own steady speed,
  and never passes the front.
- If the water stops short, the boat stops with its whole hull in deep-enough water: its bow at the
  last sample deep enough for it. If the canal is never deep enough, it stays in the lock.
- If the dug canal is joined to the dock and fully wet, the boat reaches the end of the dug canal
  and the canal is **complete** (once). The boat edges across and moors against the quay, the
  passengers walk ashore one after another and join the crowd, everyone cheers, and after the
  unloading time it carries on along the outflow, fading out over the last stretch as it leaves the
  map.
- On completion a four-note chime plays and a banner, "The canal is open.", shows for a few
  seconds. The dock's column of light goes out and the dock is sealed in red wax.
- Closing the weir at any stage fades the boat out and returns it to the lock with its passengers
  aboard, and completion resets.
- Wooden creaks and a low hush play while the boat moves.

## Acceptance criteria

- [ ] AC-1: The boat waits until the front is a delay ahead, never passes it, and stops at the last
      wet cell. (check: `tests/boat.test.ts` › "Boat" tests)
- [ ] AC-2: When the water is stopped, the whole boat stays in deep water. (check:
      `tests/game.test.ts` › "keeps the whole boat in deep water when the water is stopped by a
      crest"; `tests/water.test.ts` › "boatStopDistance" tests)
- [ ] AC-3: The boat moors at the dock only when the canal is joined and the water reaches it; it
      unloads for the unloading time, then leaves the map. (check: `tests/boat.test.ts` › "Boat at
      the dock" tests)
- [ ] AC-4: Completion fires once when the boat reaches the dock. (check: `tests/game.test.ts` ›
      "completes the canal when the boat reaches the dock, once…")
- [ ] AC-5: Passengers walk ashore in turn, and the crowd cheers while the boat is moored. (check:
      `tests/world.test.ts` › "World: passengers, mooring and retaining walls" tests)
- [ ] AC-6: Closing the weir returns the boat, with its passengers, to the lock from any stage, and
      clears completion. (check: `tests/boat.test.ts` › "returns to the lock when the lock closes,
      from any stage"; `tests/game.test.ts` › "starts again when the lock is closed…")
- [ ] AC-7: A full run on a seeded map ends with the boat docked. (check: `tests/game.test.ts` ›
      "plays a full run: dig the route, open the lock, the boat docks"; `e2e/sandbox.spec.ts`)

## Tuning

`boat.speed`, `delay`, `bowClearance`, `minDepth`, `unloadTime`.

## Out of scope

- Multiple boats or boat types (original spec §13).

## Decisions

- 2026-12-20: The "The canal is open." banner stays for now. It is to be replaced by something
  that is not on-screen text, still to be designed.
- 2026-12-20: Levels are still to come; the sandbox is for the alpha only. Moorings, passengers,
  the crowd and the outflow are confirmed, replacing the original design.

## Open questions

- What happens after completion once levels exist: the original spec's soft "next level" prompt,
  or something else?
- What replaces the completion banner?
