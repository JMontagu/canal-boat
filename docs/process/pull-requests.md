# Pull requests

- Every pull request is a `gh stack` stack (`gh extension install github/gh-stack`), even a single
  PR. Never stack branches by hand: twice, commits were stranded on a branch whose PR had merged.
- Submit with `gh stack submit --auto --open`: the agent's shell is non-interactive, and without
  `--open` the PRs are drafts. Then write each description with `gh pr edit <n> --body-file <file>`.
- After anything merges or changes on GitHub, run `gh stack sync`, and check what is still open
  before pushing more.
- The owner merges, with `gh stack merge`.
