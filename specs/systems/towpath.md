---
id: towpath
title: Towpath
status: built
owner:
updated: 2026-12-28
code:
  [
    src/core/config.ts,
    src/core/towpath.ts,
    src/core/pound.ts,
    src/core/earthworks.ts,
    src/core/heightmap.ts,
    src/core/keepOut.ts,
    src/core/routePlanner.ts,
    src/core/footprint.ts,
    src/core/bareGround.ts,
    src/core/bridgeSpan.ts,
    src/core/pathBridges.ts,
    src/core/canalWorks.ts,
    src/core/pathReroute.ts,
    src/core/pathCrossings.ts,
    src/core/site.ts,
    src/core/canal.ts,
    src/core/changes.ts,
    src/core/digCrew.ts,
    src/core/game.ts,
    src/core/revised.ts,
    src/view/terrainMesh.ts,
    src/view/masonry.ts,
    src/view/world.ts,
    src/view/people.ts,
    src/view/structures.ts,
    src/ui/panel.ts,
    src/main.ts,
    src/studio/subjects.ts,
    src/studio/earth.ts,
    src/studio/land.ts,
    src/core/room.ts,
    src/core/quayLink.ts,
    tests/room.test.ts,
  ]
tests:
  [
    tests/towpath.test.ts,
    tests/pound.test.ts,
    tests/earthworks.test.ts,
    tests/holdingWalls.test.ts,
    tests/surveySlopes.test.ts,
    tests/pathOverWorks.test.ts,
    tests/pathBridges.test.ts,
    tests/routePlanner.test.ts,
    tests/mapgen.test.ts,
    tests/world.test.ts,
    tests/digCrew.test.ts,
    tests/game.test.ts,
    tests/changes.test.ts,
    tests/revised.test.ts,
    tests/site.test.ts,
    tests/bareGround.test.ts,
    tests/liveColours.test.ts,
    tests/fingerprint.test.ts,
    e2e/sandbox.spec.ts,
    qa/playthrough.spec.ts,
  ]
---

# Towpath

## Goal

A canal of the 1790s is a channel and a towpath: a level track along one bank, where a horse can
walk and haul. The crew builds both together, so the player's line becomes a finished piece of
engineering, with a working side and a wild side, and not just a ditch with water in it.

## Behaviour

### Where it runs

- **One side, all the way.** The towpath runs along one bank of the canal the player digs, without
  a break, from the lock to the canal's end. It never changes sides.
- **The quay's side.** The map fixes the side: the bank that the dock's quay stands on for a canal
  that arrives facing the way the outflow leaves. When such a canal joins the dock, the towpath
  runs up to the quay with a gentle rise, and the quay carries it on. The stub at the lock has it
  from the start, so the player can see which side it is before the first line.
- **Arriving the other way round:** a line may also reach the dock almost backwards, which leaves the
  towpath across the water from the quay. That is allowed. The towpath then stops tidily at the
  dock, and the canal opens and the boat moors as usual.
- The other bank, the **offside**, stays as it is today: bare earth sloping up to the grass.
- The supply and outflow canals keep their stone lining and have no towpath.

### Its shape

- **A level shelf** beside the water, at one height above it from end to end, as the water is level.
  It is part of the canal's ground, cut or banked with it (see [pounds](pounds.md)):
  - on level land, where the water is flush with the ground, a low bank standing a little above the
    water, sloping down to the land on its far side;
  - on an embankment, the embankment's top is wider on that side to carry it;
  - in a cutting, a ledge above the water, with the cutting's bank rising from its far edge. The
    cutting is that much wider on that side.
- **Land too high to cut:** the towpath climbs with the bed, smoothly and with no step.
- **Tight places:** where something that must stay (a house, the lock, the dock, a canal already
  dug) leaves too little room, the towpath narrows a little, easing in and out, but never below its
  least width. A holding wall stands at its far edge where a slope would have stood.
- **No room at all:** a canal needs room for its channel and a towpath of the least width. Where a
  line leaves less, it is blocked there, in ochre ink that stops at the pinch, as for any other
  blocked line (see [survey](survey.md)). So some lines squeezed past a house or the player's own
  canal on the towpath's side, which could be approved before, no longer can.
- **The village path gives way, not the towpath:** it never blocks a line, and a holding wall that
  keeps the works off it stands clear of the towpath's least width. Where there is no room for that,
  the path is pushed aside, as in the known limit of [pounds](pounds.md).

### The protected width of a canal

- Every canal already there has a **protected width** that no new line may build into: its channel
  (the whole width of its water, not only its bed), its offside bank, and its towpath at the least
  width. For the supply and outflow canals, which have no towpath, it is the channel and its stone
  lining.
- So two stretches of the player's canal stay about 5 to 8 units apart, centre to centre, depending
  on which sides face each other, and always far enough that neither canal's bank cuts into the
  other's least towpath. Before, they could come within 2.25, with their water overlapping.
- A line whose own channel, bank and least towpath would reach into it is blocked there, in ochre,
  whichever side it comes from. So canals never cross, merge or share a bank.
- Between the protected width and the full works there is some give: where two stretches of canal
  pass close by, their slopes give way to holding walls and either towpath may narrow, the older one
  too. Undoing the newer line gives the older towpath its width back.
- The canal end, where the next line joins on, and the dock, where the last one arrives, are the
  exceptions: a line may always meet the canal there. At the dock that covers the end of the outflow
  the line joins, from any direction a line can arrive in today, however far round.
  This covers about the last 8 units before the dock. A line that comes in from the quay's side may
  still cut into the quay, as today.

### How it looks

- **Bare earth with stones poking through.** This is a rural canal, so the towpath is not surfaced:
  it is the canal's own earth, trodden hard, with field stones of mixed sizes showing through,
  scattered unevenly and half buried.
- **Plainly not the canal's banks,** though both are earth. The banks are loose, dark, fresh-dug
  and sloping. The towpath is packed, paler and drier, flat, and stony.
- **Plainly not the village path** either. That is old: winding, sunk, ragged at the edges, and
  without stones. The towpath is one even width, dead level, and always beside the water.
- A narrow strip of bank slopes up from the water to it.
- The stones lie flat to the ground, so nothing stands up from it. They follow the map's seed, and
  stay where they are as the canal grows and as lines are undone and redone.
- It is part of the ground, painted and shaped with it. From far off the stones blend into its paler
  tone, so it still reads as a track. Every canal has one, as long as the canal.
- It doesn't depend on what grows beside it. If grass later grows back over the banks, the towpath
  is the line that stays bare.
- It is a new look, so the build pauses for it: a studio subject shows it on level land, on an
  embankment, in a cutting, on a bend and beside the village path, and the owner approves the sheet
  before it goes into the world (`docs/process/look-dev.md`).

### How it is built

- The crew makes it in the same pass as the digging: the shelf forms with the bank, already
  trodden and stony just behind the crew. It takes no extra time, and there is nothing more to approve.
- Trees and flowers on it are part of the works' footprint: drawn on paper in the survey and cleared
  with the rest (see [nature-and-clearing](nature-and-clearing.md)). No grass grows on it.
- **No more spoil piles.** The crew leaves no heaps of earth beside the canal, on any line: the earth
  they dig is taken to go into the towpath and banks. The land past the works stays as it was, with its
  grass. The dust and the sound of digging stay.
- Undo takes it away with its line, and redo brings it back.

### In the survey

- **The towpath is not drawn.** A canal always comes with one, on the side the stub already shows, so
  the survey of the canal is the survey of its towpath.
- The low bank that carries it on level land gets no hachures: they still show only where the canal
  itself is embanked or cut.
- What the survey does draw makes room for it: the hachures start from its outer edge, the trees and
  flowers in its way turn to paper.

### Where the village path meets it

- **At a bridge,** nothing about how the bridge is built changes: its size, look, ramps and paper
  drawing follow today's rules. So over a cutting it still reaches from one top edge to the other, and
  is longer where the towpath makes the cutting wider. The towpath simply runs on through it, clipping through the stone abutment on its side and
  coming out beyond, at its full width. Any flaw this causes in how the towpath and a bridge, or its
  ramps, meet is accepted for now, and the build doesn't work round it: a later spec redesigns the
  bridges to carry the towpath under them. The boat must still pass.
- **Along the bank:** a village path re-routed beside the canal keeps `path.towpathOffset` from the
  outer edge of the works, which now includes the towpath, so the two never merge.
- The two paths never join.

## Acceptance criteria

- [x] AC-1: Every dug canal has a towpath along the whole of one bank and none on the other, on the
      side the map fixes, the stub included, on 12 seeds. (check: `tests/towpath.test.ts` › "towpath AC-1: …", seeds 1 to 12)
- [x] AC-2: The towpath is level across its width and `towpath.height` above the water, over level
      land, embankments and cuttings, except where it climbs (AC-3) or rises to the quay (AC-11).
      (check: `tests/towpath.test.ts` › "towpath AC-2 and AC-3: …")
- [x] AC-3: Where the land is too high to cut, the towpath climbs with the bed with no step. (check: `tests/towpath.test.ts` › "towpath AC-3: …")
- [x] AC-4: In a tight place the towpath narrows, never below `towpath.minWidth`, and nothing that
      must stay is touched. A line with less room than that is blocked at the pinch, drawn in ochre,
      and can't be approved. (check: `tests/room.test.ts` › "towpath AC-4: tight places")
- [x] AC-5: The towpath appears as the crew passes, and a line takes no longer to dig than before.
      (check: `tests/towpath.test.ts` › "towpath AC-5: …")
- [x] AC-6: Exactly the trees and flowers in the way of the works, towpath included, are marked in
      the survey and then cleared; no grass grows on the towpath. (check: `tests/towpath.test.ts` › "towpath AC-6: …"; `tests/surveySlopes.test.ts` › "pounds AC-10")
- [x] AC-7: Undo restores the land exactly, and redo brings back the same towpath. (check: `tests/towpath.test.ts` › "towpath AC-7: …")
- [x] AC-8: While aiming, the survey draws no towpath, and no hachures on level land, but where the
      canal is embanked or cut its hachures match the works then built, towpath included. (check: `tests/towpath.test.ts` › "towpath AC-8: …")
- [x] AC-9: Village-path bridges are built by today's rules, the towpath runs unbroken through them
      at its full width, and the boat still passes. (check: `tests/towpath.test.ts` › "towpath AC-9, AC-10 and AC-12: …")
- [x] AC-10: A village path re-routed along the bank stays clear of the towpath. (check: `tests/towpath.test.ts` › "towpath AC-9, AC-10 and AC-12: …")
- [x] AC-11: When the canal joins the dock with its towpath on the quay's side, the towpath meets the
      quay with no gap or step. Arriving the other way round is allowed too: the towpath stops at
      the dock, clear of the water, and the canal still completes. (check: `tests/towpath.test.ts` › "towpath AC-11: …"; playthrough shot 18-watch-leave)
- [x] AC-12: On every tested seed the guaranteed route still fills to the dock, and a straight dig
      over the hill still stalls. (check: `tests/towpath.test.ts` › "towpath AC-9, AC-10 and AC-12: …", both cases)
- [x] AC-13: Changing any `towpath` setting live reshapes or recolours the towpath already dug, and
      undo and redo still restore the land exactly. (check: `tests/towpath.test.ts` › "towpath AC-13: …"; `tests/liveColours.test.ts`)
- [x] AC-14: The owner approves the towpath's studio sheet before it goes into the world, and a QA
      playthrough screenshot shows it told apart at a glance from the village path and bare earth.
      (check: manual; the owner approved the studio sheet and the playthrough, 2026-12-28)
- [x] AC-15: A line that would build into the protected width of any canal already there (the
      player's own, supply or outflow), from either side, is blocked in ochre and can't be approved;
      one just outside it can be. Carrying on from the canal end and joining the dock are never
      blocked by it. (check: `tests/room.test.ts` › "towpath AC-15: …")
- [x] AC-16: Where two stretches of canal pass as close as is allowed, both keep their channel, their
      banks hold the water, and both towpaths are at least `towpath.minWidth` wide. (check: `tests/room.test.ts` › "towpath AC-16: …")
- [x] AC-17: Aiming stays as smooth as before: no plan of bridges, ramps, walls and re-routes takes
      longer than 0.5 s, as in pounds AC-18. (check: manual: 60 aims on each of seeds 1 to 12, worst 241 ms before and 276 ms after)
- [x] AC-18: Digging leaves no spoil piles: past the outer edge of the works the ground and its grass
      are exactly as before. The spoil's code, setting and drawing are gone, and the specs that
      describe it are updated. This replaces digging AC-5. (check: `tests/towpath.test.ts` ›
      "towpath AC-18: …", and reading the specs)
- [x] AC-19: The boat moors against the quay, on the quay's side of the canal, whichever way the line
      arrives at the dock. Today it shifts away from the quay. (check: `tests/world.test.ts` › "edges the boat across to the quay while moored…")

## Known limits

- A canal that bends more tightly than the crew would dig, weaving to and fro across the village
  path, may leave no room for a path within its own rules: the re-routed path can then bend too
  tightly or climb too steeply. It still never touches the water.
- A canal that ends just past the path may push it round the end instead of bridging it, as the
  works now reach further.

## Tuning

A new `towpath` group in `src/core/config.ts`, shown as "Towpath". All are read when the ground is
worked out or drawn, so a live change reshapes the canal already dug. A change made while water is
in the canal takes effect once it has drained, as for the other earthworks.

- `towpath.height` (0.3): how far the track stands above the water.
- `towpath.width` (1.6): the track's width.
- `towpath.minWidth` (0.8): the narrowest it may be pinched to. It decides which lines can be
  approved, so a live change applies to the next line; a line already dug stays.
- `towpath.verge` (0.3): the bare strip between the track and the water's edge.
- `towpath.stones` (0.5): how stony it is, from 0 (none) to 1. Applies at once.
- `look.towpathColor`: the trodden earth's colour. Applies at once.
- `canal.spoilClearance` goes, with the spoil piles.

## Out of scope

- The horse, the towrope and the boat being towed: the boat still moves under its own power. A later
  spec.
- Hedges, fences, mileposts, horse slips, culverts, rope grooves and the lengthsman and his cottage.
- Any change to the bridges. A later spec covers how they look and feel, with the towpath passing
  under them.
- Changing sides, and so turnover and split bridges. That later spec could also join the towpath to
  the quay when a line arrives the other way round.
- The player choosing the side, or placing the towpath by hand.
- A towpath on the supply and outflow canals.
- Mud, wear and upkeep.
- Grass growing back over the canal's banks as time passes, so that the towpath shows as the line
  kept bare. A later spec: it changes [pounds](pounds.md) AC-19 (the banks are always bare earth).

## Decisions

- 2026-12-28: Requested. The canal has a towpath beside it, visually distinct and built as part of
  the canal. A new system spec, as it touches digging, pounds, the village path and the survey.
- 2026-12-28: It runs on the quay's side for the whole canal, not on the downhill side, which would
  change along the line and need turnover bridges.
- 2026-12-28: The canal passes through rural country, so the towpath is bare earth with stones
  poking through, not laid gravel, and has no fence or hedge. It must still stand out from the
  canal's own earth.
- 2026-12-28: The horse waits for a later spec.
- 2026-12-28: Only the player's canal has one, not the stone-lined supply and outflow canals.
- 2026-12-28: Grass growing back over the banks is a later spec. The towpath has to stand out
  without it.
- 2026-12-28: The survey doesn't draw the towpath: it follows the canal in a standard way, so the
  line stands for both.
- 2026-12-28: In tight places it narrows a little, and the survey blocks a line with no room for the
  canal and a narrow towpath together.
- 2026-12-28: The least width is 0.8.
- 2026-12-28: Requested. No line may build into the protected width of a canal already there. It
  covers the supply and outflow canals too.
- 2026-12-28 (code audit): It is 1.6 wide, not the 1.2 first chosen: the water is about 5.35 across
  (`canal.width`, 2.5, is only the bed), so 1.2 would be a thin strip beside it.
- 2026-12-28 (code audit): It stands 0.3 above the water. The water is flush with level land, so a
  towpath at the land's height would be at the waterline.
- 2026-12-28 (code audit): Bridges stay as they are and the towpath clips through them. An arch over
  both water and towpath would make them about 15 to 16 long and 3.0 to 3.25 high (10.8 and 2.0
  today), so their redesign, with the towpath, is a later spec.
- 2026-12-28: Flaws where the towpath meets today's bridges are accepted, and left to the later
  bridge spec.
- 2026-12-28 (code audit): The moored boat shifts away from the quay today. This build fixes it.
- 2026-12-28 (code audit): A line may arrive at the dock with its towpath away from the quay. It is
  allowed, not blocked; later specs will explore bridges.
- 2026-12-28 (code audit): The low bank on level land is part of the towpath, not an embankment, so
  it is not hachured. This amends [pounds](pounds.md) AC-4, where level land gets no embankment: it
  now has the towpath's low bank on one side.
- 2026-12-28 (code audit): Lines that cut into the quay are not blocked, as today: blocking them
  would refuse many ordinary arrivals from the quay's side.
- 2026-12-28 (code audit): Bridges keep today's rules, not one fixed size: over a cutting, a bridge
  still reaches from edge to edge (pounds AC-15), so it is longer where the towpath widens the
  cutting.
- 2026-12-28: Requested. Spoil piles are removed from the game: they add nothing to play and
  complicate the towpath. The build updates the specs that mention them:
  [digging](digging.md) (AC-5 is retired), [pounds](pounds.md), [undo-redo](undo-redo.md),
  [nature-and-clearing](nature-and-clearing.md) and [look-and-feel](look-and-feel.md). The original
  game spec is kept as written; its idea of carrying and filling with spoil is dropped with them.
- 2026-12-28: For the build. The code audit's findings are in `specs/audits/towpath.md`: read them
  before exploring the code, treat them as leads to check, and delete the file in the build's final
  PR. The first PR adds this spec's row to the Index in `specs/README.md`, which was left out of the
  adoption because it clashed with `main`.

## Open questions

-
