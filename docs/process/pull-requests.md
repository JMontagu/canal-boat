# Pull requests

- Every pull request belongs to a GitHub stack, one branch per layer. A single PR is a stack of one:
  it gets a GitHub stack object when a second is added. Never chain PRs by hand: twice, commits were
  stranded on a branch whose PR had merged.
- Use `.claude/hooks/pulls.py`, on a local machine and in the cloud alike. It works over GitHub's
  REST API, because cloud sessions refuse GraphQL, and so `gh pr` and `gh stack submit`, `sync`
  and `link`.
- **Submit:** `pulls.py submit <branch>...`, bottom of the stack first, leaving out merged ones. It
  pushes them, opens a PR for each on the branch below (the lowest on `main`), and stacks them.
  Run it again after any new commit.
- Write each description with `pulls.py body <pr> <file>`; comment with `pulls.py comment`;
  `pulls.py view <pr>` shows the stack. `<pr>` is a number or a branch.
- **After a commit on a lower branch,** rebase the ones above it, then submit again:
  `git switch <top branch> && git rebase --update-refs <changed branch>`.
- **After a merge,** GitHub rebases and retargets the PRs left above. Take its version before adding
  to them: `git fetch origin`, then on each, `git reset --keep origin/<branch>`, having checked
  that it holds no commit you haven't pushed.
- A cloud session may push its stack's branches (`adopt-<id>` and one per layer) as well as the
  branch it was given.
- The owner merges, on GitHub or with `gh stack merge <pr number>`.
