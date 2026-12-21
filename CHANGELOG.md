# Changelog

All notable changes to `@goldn/core`, `@goldn/vitest` and `@goldn/cli`. The three packages are released together and share one version. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Before 1.0, a minor version may contain breaking changes.

## [0.2.0] - 2026-12-21

First release of `@goldn/cli`; it has no `0.1.0`.

### Breaking

- `Adapter.discover(root, handles)`: `handles` now maps each `<claims file>#<export>` key to the claim (`{ id, description }`) instead of the claim id. Custom adapters must read `.id` from the value.
- Claim files import `claim` from `@goldn/core`. The CLI package has no claim API: its only export is `@goldn/cli/api`.
- `@goldn/core`: `Evidence` has a required `durationMs`, taken from the test's result. Code that builds `Evidence` objects must set it.

### Added

- `@goldn/cli`: the `goldn` command with `coverage` (static, runs no tests) and `evidence` (analyzes results files written by your test runs), `--claim`, `--verbose`, `--cwd` and per-command `--help`. It requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`, because it loads your `*.claim.ts` files with Node's built-in TypeScript support.
- Reports are grouped by claims file, in the style of Vitest: one line per file (`✔ src/checkout.claim.ts (3 claims) 4ms`), then only the claims that need attention, and a summary (`Claim Files`, `Claims`, `Start at`, `Duration`). `--verbose` lists every claim with its tests. `evidence` shows how long each file's tests took; `coverage` runs no tests and shows no times.
- `@goldn/core`: `ClaimReport.file` (the claims file that declared the claim), the `claimFiles` input of `buildReport`, and `claimSites(claim)`, the files on the call stack where `claim()` was called. A claim is attributed to the claims file that called `claim()`, so a claims file that imports another one does not take its claims.
- A test or `describe` title can be `<handle>.description` of an imported claim handle, so a title always matches its claim.
- A `duplicate-test-title` error when tests of one file share a full title and at least one of them declares a claim. Results are matched by title, so none of those tests counts as evidence. A test without `satisfies` counts, and so do two claims with the same description used as titles.

## [0.1.0] - 2026-12-21

First release of `@goldn/core` and `@goldn/vitest`. Both declare `engines.node` as `^22.18.0 || ^24.0.0 || >=26.0.0`.

- `@goldn/core`: the claim API (`claim`, `deriveClaimId`, claim validation and serialization), the claim registry and claim-to-test graph, evidence and claim status evaluation, and results files.
- `@goldn/vitest`: `satisfies`, static discovery of declarations, and a reporter that writes results files.
