# Pull requests

- Open pull requests as stacks with GitHub's `gh stack` extension, even a change that is a single
  PR. Install it with `gh extension install github/gh-stack`. Don't stack branches by hand:
  twice, commits were stranded on a branch whose PR had already merged.
- `gh stack init <branch>` starts a stack on `main`; `gh stack add <branch>` adds a layer, such as
  one per stage or refactor. `gh stack submit --auto --open` pushes and opens the PRs, linked as
  a stack (the agent's shell is non-interactive, so pass `--auto`; without `--open` they are
  drafts). Then write each description with `gh pr edit <n> --body-file <file>`.
- After anything merges or changes on GitHub, run `gh stack sync`, which rebases each branch onto
  the one below and retargets the PRs. Check what is still open before pushing more.
- `gh stack merge` merges the stack, or everything up to one PR, all at once or not at all. The
  owner merges.
