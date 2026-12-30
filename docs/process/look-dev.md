# New entities: look-dev before the world

A new entity, or a change to how one looks, is designed and refined in the look-dev studio while
it is still cheap to change, and only then put into the game world.

1. **Spec** the entity as for any feature (see Specs in `AGENTS.md`).
2. **Studio:** build its view class so it can be drawn on its own, and add a subject for it to
   `SUBJECTS` in `src/studio/subjects.ts`: its variants side by side on flat ground
   (`flatSite`), with a note for the reviewer. Open `/studio.html?subject=<id>` in `npm run dev`
   to orbit round it.
3. **Review:** `STUDIO=<id> npm run studio:sheet` saves `studio-out/<id>.jpg`, one contact sheet
   of every studio camera: front, three-quarter, above, and the player's camera at the game's
   default distance and closest zoom, on grey-and-white checks (one square is one unit) under the
   game's daylight. Show the owner the sheet and refine until they are happy with the design.
   Commit the approved sheet as `docs/studio/<id>.jpg` in the studio's PR, commit it again after
   each new approval, and show it in the PR's description.
   An animation video asked for during design is for quick feedback before deeper investment:
   make it small, at a low frame rate, short and to the point, in whatever format is cheapest to
   produce (such as a 480x270 GIF at 10 frames a second).
   A change confined to the studio doesn't touch the game, so it needs `npm run check` but not
   `npm run e2e` or `npm run qa:play`; those wait for the world.
4. **World:** only then wire it into the game (`World`, core), and check it there in the QA
   playthrough; its screenshot is the final check, and goes in the changelog.
