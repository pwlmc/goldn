# Changelog

All notable changes to `@goldn/core`, `@goldn/vitest` and `@goldn/cli`. The three packages are released together and share one version. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Before 1.0, a minor version may contain breaking changes.

## Next release

### Breaking

- `@goldn/vitest`: `satisfies` returns the test title and no longer wraps a test function. The `satisfies(claim, fn)` wrapper is removed. Migration: `it(title, satisfies(c, fn))` becomes `it(satisfies(c), fn)`. To keep your own title, write `it(satisfies(c, title), fn)`.
- `@goldn/vitest`: `satisfies()` anywhere except as the first argument of `it(...)` or `test(...)` is an error, including `describe(...)`, `.each` and `.for`. `it.each`, `test.each`, `it.for` and `test.for` are not supported yet.
- `@goldn/vitest`: the reporter no longer writes `claimIds`, and goldn no longer cross-checks claim ids at run time for Vitest. goldn matches a result to its declaration by the file and the full title. The optional `claimIds` field of the results file format still exists in `@goldn/core` for other adapters.
- `@goldn/core`: `Evidence` has a required `durationMs`, taken from the test's result. Code that builds `Evidence` objects must set it.
- `goldn coverage` output changed: a claim is `covered` or `uncovered`, with no reason lines, test states or summary of statuses a static run cannot report. `goldn evidence` and `goldn coverage` both print a different layout (see below), so scripts that parse the text need updating.

### Added

- `satisfies(claims, title?)` takes an optional second argument, a string literal. When given, it is the test title and goldn generates nothing.
- For an array of claims, the generated title joins the descriptions with " and ". Each description after the first starts with a lowercase letter, for example `An approved payment marks the order as paid and a declined payment marks the order as failed`.
- `titleOfClaims(claims)` in `@goldn/core` builds the generated title. Adapters use it.
- A generated title is an error when another claim has the same description, because a test that passes the other claim at run time could not be told apart. Give `satisfies()` an explicit title.
- `--verbose` for `goldn coverage` and `goldn evidence`.
- Reports are grouped by claims file, in the style of Vitest: one line per file (`✔ src/checkout.claim.ts (3 claims) 4ms`), then only the claims that need attention, and a summary (`Claim Files`, `Claims`, `Start at`, `Duration`). `--verbose` lists every claim with its tests. `evidence` shows how long each file's tests took; `coverage` runs no tests and shows no times.
- `@goldn/core`: `ClaimReport.file` (the claims file that declared the claim), the `claimFiles` input of `buildReport`, and `claimSites(claim)`, the files on the call stack where `claim()` was called. A claim is attributed to the claims file that called `claim()`, so a claims file that imports another one does not take its claims.
- Claim handles can be members of a namespace import: `import * as claims from "./checkout.claim.ts"`, then `satisfies(claims.failedPayment, …)` and `claims.failedPayment.description`. Namespaces from packages, type-only namespace imports, computed element access (`claims[name]`) and shadowed namespaces are still rejected.
- Claim handles can be default exports: `export default claim(…)` in the claims file, then `import failed from "./checkout.claim.ts"` (also `import { default as failed }` and `claims.default`) in the test. A default export is keyed by its module (`<claims file>#default`), whatever the local name.
- `claims(name, descriptions)` in `@goldn/core` declares a pack of claims: `export const checkoutClaims = claims("checkout", { failedPayment: "A failed payment leaves the order unpaid" })`. Each id is `<name>.<key kebab-cased>` (`checkout.failed-payment`), so rewording a description does not change it. A test references a key: `satisfies(checkoutClaims.failedPayment, …)`, `checkoutClaims["needs-quotes"]` for a key that is not an identifier, also through a default export or a namespace import (`all.checkoutClaims.failedPayment`). Destructuring a pack is a local declaration and is rejected.
- `handleKey(file, exportName, member?)` in `@goldn/core` builds the keys of the `handles` map passed to `Adapter.discover`. An exported claim keeps `<file>#<export>`; a pack member gets its own key that cannot equal an export's, so `a.b` as an export never aliases key `b` of pack `a`. Custom adapters should build lookup keys with it. Literal bracket access (`ns["x"]`) is accepted for namespace members too.
- `@goldn/cli` ships its own README (commands, exit codes, report layout and `@goldn/cli/api`) instead of a copy of the main one. The `@goldn/core` and `@goldn/vitest` READMEs now hold their API reference. The main README keeps the guide, the claim-writing API and an overview of the supported adapters.

## [0.2.0] - 2026-12-21

First release of `@goldn/cli`; it has no `0.1.0`.

### Breaking

- `Adapter.discover(root, handles)`: `handles` now maps each `<claims file>#<export>` key to the claim (`{ id, description }`) instead of the claim id. Custom adapters must read `.id` from the value.
- Claim files import `claim` from `@goldn/core`. The CLI package has no claim API: its only export is `@goldn/cli/api`.

### Added

- `@goldn/cli`: the `goldn` command with `coverage` (static, runs no tests) and `evidence` (analyzes results files written by your test runs), `--claim`, `--cwd` and per-command `--help`. It requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`, because it loads your `*.claim.ts` files with Node's built-in TypeScript support.
- A test or `describe` title can be `<handle>.description` of an imported claim handle, so a title always matches its claim.
- A `duplicate-test-title` error when tests of one file share a full title and at least one of them declares a claim. Results are matched by title, so none of those tests counts as evidence. A test without `satisfies` counts, and so do two claims with the same description used as titles.

## [0.1.0] - 2026-12-21

First release of `@goldn/core` and `@goldn/vitest`. Both declare `engines.node` as `^22.18.0 || ^24.0.0 || >=26.0.0`.

- `@goldn/core`: the claim API (`claim`, `deriveClaimId`, claim validation and serialization), the claim registry and claim-to-test graph, evidence and claim status evaluation, and results files.
- `@goldn/vitest`: `satisfies`, static discovery of declarations, and a reporter that writes results files.
