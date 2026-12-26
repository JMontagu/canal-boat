# TODO

- [ ] Open design questions and the next milestones.
- [ ] Performance budgets (frame time, tree and flower counts).
- [ ] Browsers and hardware the alpha must support.
- [ ] QA step retries: suggested, not ruled on. Left out so far because a retry would have hidden
      a real slowdown (paper flowers under SwiftShader, PR #26).
- [ ] QA camera: the mouse wheel has no effect in the `path-scar` step, so its screenshot is wide.

Look-and-feel build (PR #64), as of 2026-12-23:

- [ ] **Bug, older than this build:** dark, jagged-edged patches on flat ground round the lock, dock and
      village. Likely cause, from reading the shader: on ground dead level at a contour's height
      `fwidth` is 0, so the contour ink in `src/view/terrainMesh.ts` fills it instead of drawing a
      line. Suggested fix: no ink where the ground has no slope. Needs the owner's go-ahead, as it
      is outside the spec.
- [ ] Speed: the look costs about 10 to 20% of the frame rate on an M4 Pro (1440 x 900 at double
      resolution, no frame limit, 2026-12-27): 79 to 104 fps through a full run, against 89 to 120 before
      it, with the Mac busy. A mid-range laptop is not yet measured (AC-6, AC-16). Under SwiftShader trees
      were about half the cost; recommended next if it is too slow: draw far trees with fewer leaves.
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
