# Contributing

This project is a single-file Home Assistant card: `dist/glass-light-card.js`
is the source of truth (there is no build step) and is shipped as-is via HACS.

## Code style

- Plain browser JavaScript in a single file, loaded as-is: no build step, no dependencies, no imports.
- Use `var` and function expressions. `class ... extends HTMLElement` is used for custom elements. Do not use `let`, `const`, arrow functions or template literals in `dist/`.
- Escape everything that goes into `innerHTML` with the `esc()` helper.

## Commits

- One logical change per commit — if the diff does two things, split it.
- Imperative, short subject line (~72 chars), no trailing period, e.g.
  `Fill grid slot in collapsed state (v1.0.2)`.
- Use the body to explain *why*, not *what* — the diff shows what. Reference
  the issue or PR when it helps.
- Never commit a broken `dist/glass-light-card.js`: `node --check` and
  `node test/smoke.js` and `node scripts/external-urls.mjs` must pass on the commit
  itself.
- Don't hand-edit `dist/` files with unrelated changes; the file is what HACS
  users install, so keep it clean and reviewable.
- Version bumps happen only at release time — see "Releases" below.

## Pull requests

1. Branch from `main`, one PR per logical change.
2. Fill in the PR template checklist.
3. CI must be green before merge. The checks are **HACS validation**,
   **JavaScript syntax** and **Smoke test** (Validate), and **Third-party URL scan**
   and **CodeQL** (Security). Do not merge with a red check or by bypassing it.
4. The maintainer reviews and merges.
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

## Security

Third-party origins in `dist/` must be allowlisted in `scripts/external-urls.mjs`.
Workflow actions are pinned to full commit SHAs with a version comment; Dependabot
proposes updates. Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Reporting bugs

Open an issue with the card version, Home Assistant version, your config, and
the browser console output. Include a minimal reproduction.
