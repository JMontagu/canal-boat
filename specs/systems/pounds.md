---
id: pounds
title: Pounds, embankments and cuttings
status: built
owner:
updated: 2026-12-28
code:
  [
    src/core/pound.ts,
    src/core/earthworks.ts,
    src/core/keepOut.ts,
    src/core/slopePreview.ts,
    src/view/hachures.ts,
    src/core/canal.ts,
    src/core/water.ts,
    src/core/site.ts,
    src/core/lineJob.ts,
    src/core/routePlanner.ts,
    src/core/surveyor.ts,
    src/core/retaining.ts,
    src/core/config.ts,
    src/view/waterMesh.ts,
    src/view/surveyGuide.ts,
    src/view/retainingWalls.ts,
    src/core/changes.ts,
    src/core/digCrew.ts,
    src/core/lockRun.ts,
    src/core/pathBridges.ts,
    src/core/bridgeSpan.ts,
    src/core/pathRamps.ts,
    src/core/canalWorks.ts,
    src/core/pathReroute.ts,
    src/core/pathCrossings.ts,
  ]
tests:
  [
    tests/pound.test.ts,
    tests/earthworks.test.ts,
    tests/holdingWalls.test.ts,
    tests/surveySlopes.test.ts,
    tests/pathOverWorks.test.ts,
    tests/canal.test.ts,
    tests/water.test.ts,
    tests/waterMesh.test.ts,
    tests/retaining.test.ts,
    tests/surveyGuide.test.ts,
    tests/mapgen.test.ts,
    tests/game.test.ts,
  ]
---

# Pounds, embankments and cuttings

## Goal

Canal water is always dead level, as real water is, and the land is shaped to hold it. The player
reads the ground for a course that stays near the water's level, and sees the crew bank the canal
up over small dips and cut it through small rises.

## Behaviour

A **pound** is a continuous stretch of canal with no lock in it. The game has one lock, so the
supply canal, the lock chamber, the dug canal and the outflow all share one level: the lock level.

- **Level water:** a pound's water has one elevation from end to end. It never slopes, bends up or
  down, or follows the land, whether filling, full or draining.
- **Level bed:** the bed lies a fixed depth below the pound's water, not below the ground. The one
  exception is land too high to cut (below).
- **Banks hold the water:** wherever there is water, the canal's edge on both sides is at or above
  it.

What the crew does depends on how far the land is from the water's level:

| Land                                   | What happens                                              |
| -------------------------------------- | --------------------------------------------------------- |
| Below the water by more than the limit | Blocked: the line can't be approved                       |
| Below the water, within the limit      | An embankment carries the canal                           |
| About level with the water             | An ordinary channel                                       |
| Above the water, within the limit      | A cutting takes the canal through, still level            |
| Above the water by more than the limit | The canal climbs with the land, and the water stops short |

### Embankments

- Earth is raised under and beside the channel, level on top, and slopes down to the land on each
  side that is low. It rises as the crew passes, in the same pass as the digging.
- **Deep drops:** the survey line is blocked where the land under the canal is lower than the limit,
  in ochre ink that stops at the drop, as for any other blocked line (see [survey](survey.md)).
- Embankments replace the [retaining walls](retaining-walls.md) on low banks. The only walls left are
  holding walls (below).

### Cuttings

- The channel is dug deeper, and its sloped banks run on up to the land above.
- **Land too high to cut:** the crew never cuts deeper than the limit, so past it the bed climbs
  with the land, smoothly and with no step. The water stays level, gets shallower over the rising
  bed, and stops where the bed meets it. All beyond is dry, as now (see
  [water-and-lock](water-and-lock.md)).
- The survey doesn't warn of this: the line can be approved, and the contour ink is there to be
  read.

### Both

- **Always bare earth:** the canal's bed and banks are dirt from edge to edge, whatever the height of
  the land it crosses, with no grass, flowers or path showing in it.
- **Trees and flowers:** the works' footprint reaches to the foot of an embankment's slopes and the
  top of a cutting's banks, so a line clears more there than on level land. While the player aims,
  every tree and flower in that footprint turns into its paper drawing, standing among the
  hachures; those outside it stay as they are. On approval the trees are felled before the digging
  and the flowers wilt, as for the canal itself (see
  [nature-and-clearing](nature-and-clearing.md)). Grass goes as the earth reaches it and does not
  grow on the slopes, as on the canal's banks.
- **In the survey,** both are drawn as hachures: short ink strokes down each slope, as old surveyors
  drew them, in the survey's own ink. They run out from an embankment and in toward a cutting, and
  follow the line as the player aims. They carry on unchanged where the land is too high to cut.
- **Holding walls:** where a slope would run into something that must stay (a house, the lock, the
  dock, the supply or outflow canal, or canal already dug), a small stone wall stands beside it and
  holds the earth back. The masons build it after the dig.
- They belong to their line: undo takes them away, with their walls, ramps and re-routed path, and
  redo brings them back.

### Where the village path meets them

The path is never cleared: it is bridged or re-routed, as in [village-path](village-path.md).

- **Over an embankment:** the bridge stands on the embankment, clear of the water, and an earth ramp
  carries the path up to it on each side, in one slope with the hump ([bridges](bridges.md)). This is
  how canal builders did it. A ramp's sides slope like an embankment's, and what stands under it is
  marked and cleared with the rest. Where there is little room (a house, the canal or another
  crossing), the ramp may be steeper, to `bridge.maxGrade`, and the bridge goes where in the
  crossing its ramps fit best.
- **Over a cutting:** the bridge reaches from one top edge to the other, however wide the cutting,
  and its ends meet the land. The arch stays the same size; the walls and their filling carry the
  lane out. Its crown is never lower over the water than on level ground, nor below the land. Where
  the land is too high to cut, the whole bridge is lifted with the bed.
- **Beside a slope:** where a slope reaches the path but the canal doesn't cross it, the path is
  re-routed clear of the slope. Its old line stays as a scar where no earth covers it. If there is
  no way round within the path's re-route rules, up to twice its usual gradient, as when it is
  squeezed between the canal and the village or canal already dug, the path stays put and a holding
  wall keeps the slope off it.
- **Along the bank:** a path re-routed beside the canal keeps `path.towpathOffset` from the outer
  edge of the slope, not from the water, wherever there is an embankment or cutting.
- **In the survey:** the paper bridge stands at the height it will be built, and a ramp or re-routed
  stretch shows as the paper strip on its new line. Ramps have hachures down their sides, and no
  hachures are drawn over the bridge or strip. The canal's own hachures follow the cursor at once;
  bridges, ramps, walls and re-routes catch up every `survey.previewEvery`, as bridges do now.

### Look-dev

Three new looks go through the look-dev studio first (see `docs/process/look-dev.md`), and the build
pauses for the owner to approve their sheets: the embankment (alone, with a holding wall, and with a
bridge and its ramps), the cutting (alone and with a bridge), and the hachures, with paper trees and
a paper bridge among them. A typical canal has a few stretches of each, and few or no holding walls.
The earthworks are part of the ground, so they need no simpler version at a distance.

## Acceptance criteria

- [x] AC-1: The water surface has the same elevation at every point of a pound, while filling, full
      and draining, over embankments, cuttings and a climb. (check: unit test: `tests/pound.test.ts`
      › "pounds AC-1" tests, `tests/water.test.ts` › "waterProfile" tests)
- [x] AC-2: Wherever the land is within both limits, the bed is the canal's depth below the water.
      (check: unit test: `tests/pound.test.ts` › "pounds AC-2")
- [x] AC-3: Wherever there is water, both edges of the canal are at or above it. (check: unit test,
      on the full runs of 12 seeds: `tests/pound.test.ts` › "pounds AC-3" tests. Ground is blended
      across half-unit grid cells, so a bank comes up to the water within one cell's diagonal, 0.71,
      of the exact edge)
- [x] AC-4: Land below the water within the limit is embanked, level on top and sloping to the land
      on each low side; level land gets no embankment, only the low bank that carries the
      towpath (see [towpath](towpath.md)). (check: unit test: `tests/pound.test.ts` ›
      "pounds AC-4", `tests/earthworks.test.ts` › "pounds AC-4" tests)
- [x] AC-5: A line over land lower than the limit is blocked at the drop, drawn in ochre, and can't
      be approved. (check: unit test: `tests/pound.test.ts` › "pounds AC-5",
      `tests/surveyGuide.test.ts` › "draws a blocked line in ochre ink…")
- [x] AC-6: Land above the water within the limit is cut through, and the water runs on past it.
      (check: unit test: `tests/pound.test.ts` › "pounds AC-6")
- [x] AC-7: Over land above the cutting limit the bed climbs with no step, the line can still be
      approved, and the water stops where the bed meets it. (check: unit test: `tests/pound.test.ts`
      › "pounds AC-7", `tests/earthworks.test.ts` › "pounds AC-7")
- [x] AC-8: A holding wall stands only where a slope would reach a house, the lock, the dock, the
      supply or outflow canal, canal already dug, or a path that can't be re-routed (AC-16), and the
      ground past it is untouched. (check: unit test: `tests/holdingWalls.test.ts` › "pounds AC-8"
      tests, and `tests/pathOverWorks.test.ts` › "pounds AC-16" for the path)
- [x] AC-9: The survey draws hachures wherever the line will be embanked or cut, with no change
      where the land is too high to cut, and what they show is what is then built. Where the land is
      too high to cut, the cutting may come out up to 1.2 units wider and 0.8 deeper than drawn, as
      the lower canal beside each point cuts into its banks. (check: unit test:
      `tests/surveySlopes.test.ts` › "pounds AC-9" tests, with straight digs over the hill on 12
      seeds)
- [x] AC-10: Exactly the trees and flowers from one outer edge of the embankment or cutting to the
      other, within their margins, are drawn on paper in the survey and then cleared, trees before
      the digging. (check: unit test: `tests/surveySlopes.test.ts` › "pounds AC-10" tests)
- [x] AC-11: Undo restores the land exactly, and redo brings back the same earthworks and walls.
      (check: unit test: `tests/pound.test.ts` › "pounds AC-11", `tests/holdingWalls.test.ts` ›
      "pounds AC-11")
- [x] AC-12: At the default limits, the guaranteed route can be built and fills to the dock, and a
      straight dig over the hill doesn't. The hill's crest is too high to cut on every seed the
      panel offers. (check: unit test, full runs on 12 seeds and the crest's height on seeds 1-99:
      `tests/mapgen.test.ts` › "pounds AC-12" tests)
- [x] AC-13: Changing `canal.maxEmbankment` live applies to the next line aimed. Changing
      `canal.maxCutting` or the shape of the slopes reshapes the canal already dug, and undo and
      redo still restore the land exactly. (check: unit test: `tests/pound.test.ts` › "pounds AC-13"
      tests)
- [x] AC-14: The owner approves the studio sheets of the embankment, cutting and hachures before
      they go into the world, and QA playthrough screenshots show the hachures and an embankment
      holding water. (check: manual, studio sheets: `docs/studio/embankment.jpg`, `cutting.jpg`,
      `hachures.jpg`, `cutting-survey.jpg`; QA screenshots: the hachures in `cancel-path-survey`,
      and low banks holding the water in `watch-leave`)
- [x] AC-15: A path bridge over an embankment is reached by a ramp on each side, no steeper than
      `bridge.grade` where there is room and never more than `bridge.maxGrade`; one over a cutting reaches
      from edge to edge. The boat passes under both, and the path meets both ends with no step.
      (check: unit test: `tests/pathOverWorks.test.ts` › "pounds AC-15" tests, also on full runs of
      12 seeds; `tests/pathBridgesRun.test.ts` › "fits under the arch")
- [x] AC-16: A path that a slope reaches without the canal crossing it is re-routed clear of the
      slope; where no re-route is found it stays put behind a holding wall. (check: unit test:
      `tests/pathOverWorks.test.ts` › "pounds AC-16" tests)
- [x] AC-17: The survey shows the bridge at the height it will be built, and the ramps and re-routed
      path where they will be laid. Trees and flowers under a ramp are marked and cleared. (check:
      unit test: `tests/pathOverWorks.test.ts` › "pounds AC-17" tests)
- [x] AC-18: Aiming stays as smooth as before: no plan of bridges, ramps, walls and re-routes takes
      longer than 0.5 s, today's slowest. (check: manual, timed on 60 lines on each of the 12 tested
      seeds before and after, in the PR)
- [x] AC-19: The canal's bed and banks are always bare earth, even where the bed lies just where the
      land was. (check: unit test: `tests/pound.test.ts` › "pounds AC-19")

## Tuning

- `canal.maxEmbankment` (1.5): the furthest the land may lie below the water. It decides which lines
  can be approved, so a live change applies to the next line; a line already dug stays.
- `canal.maxCutting` (1.5): the furthest the land may rise above the water and still be cut through
  level. A live change reshapes the canal already dug. Set high enough, it cuts through any hill,
  which is accepted.
- The embankment's shape: `canal.embankTop` (1.2), the width of its level top beside the water, and
  `canal.embankRun` (2), how far its sides run out for each unit of height. A live change reshapes
  the embankments already built.
- A change made while water is in the canal takes effect once it has drained.
- `canal.wallTolerance` goes, as low banks are embanked. The other wall settings now shape the
  holding walls.

## Out of scope

- More than one lock, so more than one pound level. The rules are written for each pound, so they
  still hold once there are more.
- Aqueducts and tunnels, to cross deep drops and hills.
- Carrying spoil to build embankments: the earth is simply there.
- Paths passing under the canal: at these heights there is no headroom.

## Decisions

- 2026-12-26: Water is dead level in each pound, and the canal's edge is never below it. Small
  drops are embanked, and drops past a limit are blocked.
- 2026-12-26: Small rises are the inverse: cut through, up to a limit. Past it the canal climbs with
  the land and the water stalls, so reading the hill still matters.
- 2026-12-26: Embankments replace the retaining walls on low banks. A small stone wall is allowed
  only where an embankment's slope would run into something protected.
- 2026-12-26: The drop limit starts at 1.5 m. The cutting limit starts the same, as its inverse, in
  a setting of its own.
- 2026-12-27: The survey shows embankments and cuttings as inked hachures, with no hint of where the
  water will stall: the contour ink tells that.
- 2026-12-27: Changing the cutting limit or the slopes' shape live reshapes the canal already dug, as
  config drives the world.
- 2026-12-27: The path climbs to a bridge over an embankment on earth ramps, no steeper than its own
  gradient (1 in 6).
- 2026-12-27: A path that a slope reaches is re-routed. Only where it is squeezed, with no way round,
  does a wall hold the slope back.
- 2026-12-27 (code audit): Tight spots follow the path's existing rules: up to twice the usual
  gradient, and hard layouts accepted rather than tuned for. Bridges over cuttings keep today's
  height over the water, so their hump flattens as the cutting deepens.
- 2026-12-27 (code audit): The water today follows the bed down falling land, although
  water-and-lock says it is level. This spec's rule replaces that.
- 2026-12-27 (code audit): By calculation, the hill stays too high to cut on every seed, so maps
  stay as they are. If a seed fails AC-12, only that seed's hill is raised.
- 2026-12-27 (build): On a hill too high to cut, the hachures may slightly understate the cutting
  (AC-9). Measured on 12 seeds, few points lie outside them and no tree is left on moved ground, so
  it is accepted rather than tuned for.
- 2026-12-27 (build): A holding wall's coping is lit from above, so it is lighter than on the first
  approved sheet. The owner accepted it, and the sheet is updated.
- 2026-12-27 (owner, from play): The canal must always be dirt (AC-19). The bed was painted as grass
  where it lay just where the land had been.
- 2026-12-27 (build): The paper bridge over a cutting stands where it will be built, so the higher the
  land, the flatter it is and the more of it is in ground still to be dug. The owner approved the
  sheet (`docs/studio/cutting-survey.jpg`).
- 2026-12-27 (build): Known limits. Where there is no way round and the path is too close to the
  canal for a wall to fit between them, it is pushed off the slope instead of staying put, however
  steep that is: this happened on 1 of 720 survey lines tried over the 12 tested seeds. A ramp is
  never heaped against a building, so where even twice the gradient does not fit, it may end in a
  bare step there: this happened on none of them.

## Open questions

-
