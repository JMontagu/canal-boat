# Specs

Specs define what the game must do. A build is done when every acceptance criterion in its build
spec passes. Code, tests and release notes follow the specs, not the other way round.

## Layout

- `game-spec-v0.1.md`: the original game spec that started the project, kept as written. It is the
  source of the design pillars (relaxed, tactile, readable) and of the long-term scope. The game
  has since moved on from it in places, so when it disagrees with a system or build spec, the
  system or build spec wins.
- `systems/`: one spec per game system, describing how it behaves now. Change a system spec when
  its behaviour changes.
- `builds/`: one spec per planned build (`0.0.N-alpha.md`). Lists the goals for that build and the
  system specs it changes.
- `audits/`: what the code audit of a spec found, `audits/<id>.md`, one at most to a spec. Working
  papers, not specs: no status, and not in the Index. The build that finishes the spec deletes its
  file. See [audit-findings](process/audit-findings.md).
- `_template.md`: copy it to start a new spec.

## Decisions

Decisions that settle a disagreement between specs. Each is also recorded in the system specs it
affects.

- 2026-12-20: Newer system and build specs win over `game-spec-v0.1.md` where they disagree.
- 2026-12-20: Levels are still to come. The single seeded sandbox map is for the alpha only.
- 2026-12-20: Survey-and-approve is the way to dig. Drag-to-dig, and anything else that
  contradicts survey-and-approve, is retired.
- 2026-12-20: The opening controls hint and the completion banner stay for now, but go against
  the "no explanations" pillar. Each is to be replaced by something that is not on-screen text.
- 2026-12-20: Additions since the original spec are confirmed as replacing its design: woods,
  wildflowers and clearing; retaining walls; the always-full lock, feeder and outflow canals; the
  village, stonework, people and passengers. (2026-12-30: the passengers are removed, see
  [boat-and-completion](systems/boat-and-completion.md).)
- 2026-12-22: The status `agreed` is renamed `adopted`. A spec is adopted when the owner says so
  in `/spec`; the adoption is opened as a PR, and `/build` starts from it.
- 2026-12-22: An adoption goes through a pull request, not straight to `main`: `main` requires a
  PR and a passing check. `/build` stacks its PRs on the adoption's, so it need not wait for the
  merge.

## Status

Each spec has a `status` in its front matter:

| Status     | Meaning                                                  |
| ---------- | -------------------------------------------------------- |
| `stub`     | Placeholder; headings only.                              |
| `draft`    | Being written; may change.                               |
| `adopted`  | Adopted by the owner; ready to build against.            |
| `built`    | Shipped; every acceptance criterion has a passing test.  |
| `replaced` | No longer current; `replaced_by` names the spec that is. |

## Acceptance criteria

- Number them (`AC-1`, `AC-2`, ...) so tests, commits and release notes can cite them.
- Write each one so it can be checked: by a unit test in `tests/`, an e2e step in `e2e/`, or a
  named manual check.
- Next to each criterion, record how it is checked once that exists, e.g.
  `tests/water.test.ts: "water stops at the lock level"`.

## Index

### Game

| Spec                                | Status |
| ----------------------------------- | ------ |
| [Game spec v0.1](game-spec-v0.1.md) | draft  |

### Systems

| Spec                                                  | Status  |
| ----------------------------------------------------- | ------- |
| [map-generation](systems/map-generation.md)           | draft   |
| [opening](systems/opening.md)                         | adopted |
| [survey](systems/survey.md)                           | built   |
| [nature-and-clearing](systems/nature-and-clearing.md) | built   |
| [digging](systems/digging.md)                         | draft   |
| [retaining-walls](systems/retaining-walls.md)         | draft   |
| [towpath](systems/towpath.md)                         | built   |
| [water-and-lock](systems/water-and-lock.md)           | draft   |
| [pounds](systems/pounds.md)                           | built   |
| [boat-and-completion](systems/boat-and-completion.md) | built   |
| [undo-redo](systems/undo-redo.md)                     | built   |
| [camera-and-controls](systems/camera-and-controls.md) | built   |
| [village-and-people](systems/village-and-people.md)   | built   |
| [village-path](systems/village-path.md)               | built   |
| [bridges](systems/bridges.md)                         | built   |
| [audio](systems/audio.md)                             | draft   |
| [tuning-panel](systems/tuning-panel.md)               | draft   |
| [look-and-feel](systems/look-and-feel.md)             | built   |
| [survey-backdrop](systems/survey-backdrop.md)         | built   |

### Process

| Spec                                                    | Status  |
| ------------------------------------------------------- | ------- |
| [audit-findings](process/audit-findings.md)             | adopted |
| [build-preflight](process/build-preflight.md)           | built   |
| [process-improvements](process/process-improvements.md) | built   |

### Builds

| Spec                                   | Status |
| -------------------------------------- | ------ |
| [0.0.14-alpha](builds/0.0.14-alpha.md) | stub   |
