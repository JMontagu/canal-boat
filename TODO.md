# TODO

- [ ] Open design questions and the next milestones.
- [ ] Performance budgets (frame time, tree and flower counts).
- [ ] Browsers and hardware the alpha must support.
- [ ] QA step retries: suggested, not ruled on. Left out so far because a retry would have hidden
      a real slowdown (paper flowers under SwiftShader, PR #26).
- [ ] QA camera: the mouse wheel has no effect in the `path-scar` step, so its screenshot is wide.

Look-and-feel build (PR #64), as of 2026-12-23:

- [ ] **Bug, dock steps skipped in QA:** with the new look the QA playthrough fails at `aim-dock`, and
      so at `approve-dock` and `wait-dock`. The camera ends up where it does in a passing run, but
      the click on the canal end starts no survey. It passed before the new look. Cause not known:
      slow frames under SwiftShader are one suspect, picking the canal end another, so check by hand
      that a player can still join the dock (a route dug through the test hook does join it). A clue: the phone e2e test, "tap the canal end", passes alone but fails the same way on a busy machine, before the new look too, so slow frames can lose a press on the canal end. For touch, a press longer than `survey.tapTime` is no tap; the mouse takes another way in and is not yet explained. By the owner's decision (2026-12-23) the three steps are
      kept but don't run (`skip` in `qa/playthrough.spec.ts`). Until they run again, QA does not
      check joining the dock or the boat mooring, `watch-leave` runs without a joined canal, and
      AC-16 is not met. To close: fix it with no time limit raised, then take out the `skip`s.
- [ ] **Bug, older than this build:** dark, jagged-edged patches on flat ground round the lock, dock and
      village. Likely cause, from reading the shader: on ground dead level at a contour's height
      `fwidth` is 0, so the contour ink in `src/view/terrainMesh.ts` fills it instead of drawing a
      line. Suggested fix: no ink where the ground has no slope. Needs the owner's go-ahead, as it
      is outside the spec.
- [ ] **Bug, older than this build, e2e test skipped:** "plays a full run" in `e2e/sandbox.spec.ts`
      fails on its last line, with the same numbers before the new look: 210 wet samples expected,
      247 found. The boat does dock. The check looks out of date, as the water runs on into the
      outflow canal once joined. Suggested fix: expect at least `pathLength`, as the QA step
      `wait-dock` does, then take out the `skip`. Until then nothing in e2e checks a full run (AC-7).
- [ ] Speed: the opening view takes about 243 ms a frame under SwiftShader, against 109 ms before the
      new look and 587 ms when it first went in. Trees are about half of it. Recommended next: draw
      far trees with fewer leaves. On an M4 Pro it runs at 142 fps, against 151 before.
      A mid-range laptop is not yet measured (AC-6).
- [ ] The trees and blooms were simplified for speed after the owner approved their sheets. They match
      at playing distance, but at the closest zoom small dark gaps show between a tree's leaves. Fix
      them, or have the owner accept them, before the in-game review (AC-10).
- [ ] `npm run qa:play` ends with "passed" even when steps fail, unless `QA_STRICT=1` is set. Read the
      `FAILED` and `SKIPPED` lines, not the summary. Recommended: make strict the default.
- [ ] Seen once, not reproduced (2026-12-27): `tests/treeKinds.test.ts` ran for 15 minutes on seed 1 at
      full CPU, then passed in 2 s, as did 25 more runs. `npm run check` had hung just before, likely
      the same way. If it happens again, take the process's stack before stopping it.
- [ ] Recommended: a frame-time benchmark in the repo, so a slowdown shows before the playthrough
      breaks. The one used here was a throwaway script.
