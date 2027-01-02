---
id: audio
title: Audio
status: draft
owner:
updated: 2027-01-02
baseline: 0.0.13-alpha
code: [src/ui/audio.ts, src/main.ts]
tests: [tests/audio.test.ts]
---

# Audio

## Goal

Soft, synthesized sound that makes the world feel physical and calm, with no sample files.

## Behaviour

- All sound is synthesized with Web Audio and starts on the first click or key press (browsers
  block autoplay): with the [opening](opening.md), the press on its start menu. Every sound call is safe before audio has started.
- **Loops:**
  - wind: a band-passed breeze whose gusts rise and fall slowly;
  - filling: a rising rush while the fill front advances;
  - lapping: soft lapping while the canal is full;
  - boat: a low hush while the boat moves, with random wooden creaks.
    The loops wait, silent, until play begins: the opening has no sound but its thud.
- **One-shots:**
  - bump: one soft, low, wooden thud as the boat touches the gates in the opening;
  - dig: a soft earthy crunch with a low thump;
  - taps: wooden taps for starting, cancelling and approving a survey, and finishing a dig;
  - weir gate: a windlass ratchet of clacks, a timber groan, a chain rattle and a heavy knock. It
    quickens opening and slows closing, sounds different each way, and leaves the loops untouched;
  - clearing: three axe blows and a crash for trees, and a dry, soft rustle for flowers;
  - masons: a few chisel taps;
  - completion: a four-note chime;
  - blocked: a soft sound with the lock's nudge.

## Acceptance criteria

- [ ] AC-1: The weir gate makes its ratchet, groan, rattle and knock, faster opening than closing,
      and does not touch the other loops. (check: `tests/audio.test.ts` › "AudioEngine weir gate"
      tests)
- [ ] AC-2: Completion rings a four-note chime; masons tap a chisel. (check: `tests/audio.test.ts` ›
      "AudioEngine completion and masons" tests)
- [ ] AC-3: Chopping and rustling are distinct and safe before audio starts. (check:
      `tests/audio.test.ts` › "AudioEngine clearing sounds" tests)
- [ ] AC-4: No audio plays before the first user interaction. (check: manual, and
      `tests/audio.test.ts` › "…does nothing before the audio has started")
- [ ] AC-5: Wind, dig, water and boat sounds play in a full run. (check: manual)

## Tuning

None in the panel.

## Out of scope

- Music (original spec §13); sample files.

## Open questions

- There is no volume control yet. The original spec puts one in an Esc menu.
