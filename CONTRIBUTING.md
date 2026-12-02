# Contributing

This project is a single-file Home Assistant card: `dist/glass-light-card.js`
is the source of truth (there is no build step) and is shipped as-is via HACS.

## Commits

- One logical change per commit — if the diff does two things, split it.
- Imperative, short subject line (~72 chars), no trailing period, e.g.
  `Fill grid slot in collapsed state (v1.0.2)`.
- Use the body to explain *why*, not *what* — the diff shows what. Reference
  the issue or PR when it helps.
- Never commit a broken `dist/glass-light-card.js`: `node --check` and
  `node test/smoke.js` must pass on the commit itself.
- Don't hand-edit `dist/` files with unrelated changes; the file is what HACS
  users install, so keep it clean and reviewable.
- Version bumps happen only at release time — see "Releases" below.

## Pull requests

1. Branch from `main`, one PR per logical change.
2. Fill in the PR template checklist.
3. CI must be green before merge: `.github/workflows/validate.yml` runs HACS
   validation, a JavaScript syntax check and the smoke test on every push and
   pull request. Do not merge with a red CI or by bypassing the check.
4. Get review approval from a maintainer before merging.
5. Keep the PR small enough to review — one change, one reason.

## Releases

Releases are automated and tag-driven:

1. When the work is ready, merge it to `main`.
2. Tag the release with semver, e.g. `git tag v1.0.3 && git push origin v1.0.3`.
3. `.github/workflows/release.yml` runs on the tag: it re-checks syntax and the
   smoke test, validates with HACS, and publishes a GitHub release with
   `dist/glass-light-card.js` and `LICENSE` attached. HACS picks the release
   up from the tag automatically.
4. Bump the version only in the release tag — never in a feature commit.

## Reporting bugs

Open an issue with the card version, Home Assistant version, your config, and
the browser console output. Include a minimal reproduction.
