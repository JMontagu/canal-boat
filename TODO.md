# TODO

- [ ] Open design questions and the next milestones.
- [ ] Performance budgets (frame time, tree and flower counts).
- [ ] Browsers and hardware the alpha must support.
- [ ] QA step retries: suggested, not ruled on. Left out so far because a retry would have hidden
      a real slowdown (paper flowers under SwiftShader, PR #26).
- [ ] QA camera: the mouse wheel has no effect in the `path-scar` step, so its screenshot is wide.

Look-and-feel build (PR #64), as of 2026-12-23:

- [ ] Speed: the look costs about 10 to 20% of the frame rate on an M4 Pro (1440 x 900 at double
      resolution, no frame limit, 2026-12-27): 79 to 104 fps through a full run, against 89 to 120
      before it, with the Mac busy. No figure from a mid-range laptop is recorded; the owner accepted
      the speed on 2026-12-27. Under SwiftShader trees were about half the cost; recommended next if
      it is too slow: draw far trees with fewer leaves.
- [ ] Seen once, not reproduced (2026-12-27): `tests/treeKinds.test.ts` ran for 15 minutes on seed 1 at
      full CPU, then passed in 2 s, as did 25 more runs. `npm run check` had hung just before, likely
      the same way. If it happens again, take the process's stack before stopping it.

Seen while building the opening, 2027-01-02:

- [ ] `e2e/sandbox.spec.ts` › "look-and-feel AC-22: contours every 1, 0.75 and 0.4" fail on and off, and
      did before the opening: something that moves likely crosses a point they compare, as two
      pictures without ink differ there.
- [ ] `tests/endPress.test.ts`, which `specs/systems/survey.md` names in several checks, does not exist:
      those tests are in `tests/press.test.ts`.
- [ ] The opening's closing view sees nearly the whole map: worth a view of its own in `npm run bench`.
