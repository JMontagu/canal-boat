# Releases

- Versions are `0.0.N-alpha`. For a release: bump `package.json`, add
  `release-notes/<version>.md`, add an entry to `CHANGELOG.md` and `release-manifest.json`,
  including the passing unit-test count.
- Between releases, each change that players will notice gets a line under `## Unreleased` at the
  end of `CHANGELOG.md`, in the same commit. A new gameplay mechanic that the QA playthrough shows
  also gets that step's screenshot in `docs/changelog/`, shown in the entry. A PR description can
  show it from `https://raw.githubusercontent.com/JMontagu/canal-boat/<commit>/docs/changelog/<file>`.
  At a release, the Unreleased entries move under the new version's heading.
