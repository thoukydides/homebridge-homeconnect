# Update CHANGELOG.md

Ask for the new version number (minor or patch) if not given. Never read the whole file.

## Find changes since the last release
- `git describe --tags --abbrev=0`
- `git log --oneline <tag>..HEAD`, and `git diff --stat <tag>`
- Include uncommitted work (`git status`).
- List only user-visible changes: omit agent guidance, CI, and developer tooling.

## Edit (by script)
Read only the first 30 lines and the lines around `[Unreleased]:` near the end.

1. Insert below `## [Unreleased]`:

```
## [vX.Y.Z] - YYYY-MM-DD
### Fixed
* **Hob:** Fan service is only created if ventilation is integrated and has not been disabled.
### Changed
* **Dryer/Washer/WasherDryer:** Added undocumented program options. (#396)
* Updated dependencies to latest versions.
```

2. Point `[Unreleased]:` at `compare/vX.Y.Z...HEAD`, and add `[vX.Y.Z]:` with `compare/<previous>...vX.Y.Z` below it. The URL starts in column 21.

## Style
- Sections, only if needed, in order: `Added`, `Removed`, `Fixed`, `Changed`.
- `* ` bullets, past tense or present statement as above; bold appliance types joined by `/`; issue numbers `(#NNN)`.
- "Updated dependencies to latest versions." goes last, only if dependencies changed.

Check `git diff CHANGELOG.md`. No other release steps.
Remind the maintainer: review and commit; run `npm version minor|patch` (this pushes); then publish the draft GitHub release.
