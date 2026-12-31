---
name: performance-review
description: Use when the game is slow, stutters, pauses or drops frames on the phone or laptop, when frame times or a performance regression need checking after a feature or before a release, or when someone asks for a performance review.
argument-hint: '[what feels slow, or a commit to compare with]'
---

# /performance-review: measure, find the cause, fix, measure again

**The owner's devices are the judge; this machine finds the cause.** Never fix a cost that no
measurement has named. A plausible cause is a guess until a breakdown shows it.

Ask for the outcome wanted first if it isn't clear: a report only, or fixes too. The target is in
`specs/systems/look-and-feel.md`, "Smooth on a phone": 60 frames a second in six views on the
owner's iPhone, and no view slower than before by more than 10%.

## The tools

| Question                              | Command                                              | Where                     |
| ------------------------------------- | ---------------------------------------------------- | ------------------------- |
| How fast are the six views?           | `npm run bench`                                      | owner's laptop, on screen |
| And on the phone?                     | `npm run bench -- phone`, then open the address      | owner's laptop and phone  |
| Which part of a view's frame is slow? | the same address with `&parts=<view>`                | the phone itself          |
| The same, without a phone?            | `npm run bench -- profile <view>`                    | anywhere, the cloud too   |
| What is slow inside one function?     | `npm run bench -- profile <view> <function>`         | anywhere                  |
| Did anything get slower?              | `npm run bench -- figures <before> <after>`          | anywhere                  |
| Does the picture look the same?       | `npm run bench -- stills`, then `-- compare <a> <b>` | anywhere                  |
| Does the game play out the same?      | `FINGERPRINT_OUT=<file> npm run fingerprint`, `cmp`  | anywhere                  |

Views: `opening`, `woods`, `out`, `survey`, `digging`, `canal`. Everything is saved in `bench-out/`
under the commit's name; the phone's results arrive there by themselves.

In the cloud there is no real graphics chip or phone. Frame rates from there mean nothing: use
`profile`, `stills` and the fingerprint there, and ask the owner to run the first three.

## The steps

1. **Before.** On the commit to compare with, save the stills and the fingerprint, and have the owner
   run the bench on both devices. Keep the figures: a "before" can't be measured from memory.
2. **Read them.** Times are in milliseconds; a frame at 60 a second has 16.7.
   - `cpu` close to `typical`: the game's own code is the cost. Go to step 3.
   - `typical` well above `cpu`: the graphics chip is. Look at triangles, draw calls, shadows and
     the size of the picture.
   - `slowest` far above `typical`: one frame does a job all at once. Step 3 names the frame.
   - Every view at half pace: Low Power Mode is on.
3. **Find the part, on something that runs like the phone.** Run `profile` for each slow view and read
   the "like a phone" half: Safari on the phone may run the game's code without its best compiler,
   several times slower than Chrome does, and in different proportions. If it doesn't show the same
   balance as the owner's figures, have the owner open `&parts=<view>` before going on.
4. **Find the function.** Run `profile <view> <function>` on the slow part, and go down until it names
   work that can be left out.
5. **Fix by doing less, not by doing it faster.** In the order that has paid off:
   - skip it when nothing it depends on has changed (compare a `revision`);
   - keep the last result and redo only what changed;
   - leave out what is too far away to matter (`NearPolyline`, `NearestOn`);
   - ask only when the answer is needed, not for every cell in advance;
   - spread a job over the frames before it shows.
6. **Prove nothing else changed,** after each fix: the fingerprint is identical, the stills are the same,
   and a test compares the short cut with the plain way. Full `npm test` too: undo and redo have
   caught what the fingerprint missed.
7. **After.** Profile again, then have the owner measure both devices on the new commit, the phone also
   with "Play ten minutes, then measure", and run `figures`. Look into every view it calls slower.
   Two runs of one build should agree within 10%; if they don't, measure again before concluding.

A saving the player can see is not for you to decide. Propose it to the owner by name with its cost,
and change its spec first. Branches and PRs go as `docs/process/pull-requests.md` says.

## The report

1. **Verdict**, in one sentence: whether each device meets the target.
2. **Figures:** the `figures` table for each device, with the commits and whether it was cool or warm.
3. **Causes:** each slow view, the part and function that cost it, in milliseconds, and the command
   that shows it.
4. **Changes** made, each with its saving, and how it was shown to change nothing else.
5. **Still open:** what is over the target, what was only measured in the cloud, and what the owner
   has to run or decide.

If the spec has a findings file (`specs/audits/<id>.md`), put the causes there too, wrong guesses
corrected, so the next review starts from them.

## Common mistakes

- Blaming uploads, shaders or the graphics chip because they are the usual suspects. Time them.
- Trusting an ordinary laptop profile for a phone's problem.
- Quoting one run. The machine's own speed moves by half; repeat it, and compare runs made together.
- Checking the picture with the game standing still only: digging, building and undo are where it
  breaks.
