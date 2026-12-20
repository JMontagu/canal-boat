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
- `_template.md`: copy it to start a new spec.

## Status

Each spec has a `status` in its front matter:

| Status     | Meaning                                                   |
| ---------- | --------------------------------------------------------- |
| `stub`     | Placeholder; headings only.                               |
| `draft`    | Being written; may change.                                |
| `agreed`   | Ready to build against.                                   |
| `built`    | Shipped; every acceptance criterion has a passing test.   |
| `replaced` | No longer current; `replaced_by` names the spec that is.  |

## Acceptance criteria

- Number them (`AC-1`, `AC-2`, ...) so tests, commits and release notes can cite them.
- Write each one so it can be checked: by a unit test in `tests/`, an e2e step in `e2e/`, or a
  named manual check.
- Next to each criterion, record how it is checked once that exists, e.g.
  `tests/water.test.ts: "water stops at the lock level"`.

## Index

### Game

| Spec                                    | Status |
| --------------------------------------- | ------ |
| [Game spec v0.1](game-spec-v0.1.md)     | draft  |

### Systems

| Spec                                                      | Status |
| --------------------------------------------------------- | ------ |
| [map-generation](systems/map-generation.md)               | stub   |
| [survey](systems/survey.md)                               | stub   |
| [nature-and-clearing](systems/nature-and-clearing.md)     | stub   |
| [digging](systems/digging.md)                             | stub   |
| [retaining-walls](systems/retaining-walls.md)             | stub   |
| [water-and-lock](systems/water-and-lock.md)               | stub   |
| [boat-and-completion](systems/boat-and-completion.md)     | stub   |
| [undo-redo](systems/undo-redo.md)                         | stub   |
| [camera-and-controls](systems/camera-and-controls.md)     | stub   |
| [village-and-people](systems/village-and-people.md)       | stub   |
| [audio](systems/audio.md)                                 | stub   |
| [tuning-panel](systems/tuning-panel.md)                   | stub   |
| [look-and-feel](systems/look-and-feel.md)                 | stub   |

### Builds

| Spec                                   | Status |
| -------------------------------------- | ------ |
| [0.0.14-alpha](builds/0.0.14-alpha.md) | stub   |
