# Changelog

This file lists all notable changes to `@goldn/core`, `@goldn/vitest` and `@goldn/cli`. We release the three packages together, and they share one version. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Before 1.0, a minor version may contain breaking changes.

## Next release

### Added

- `@goldn/core`: `scope.should(expected, { id? })` declares a claim as a sentence. The description is the scope descriptions, `should`, and the expected text. For example, `describe("Checkout").should("mark the order as paid")` has the description `Checkout should mark the order as paid`. The id is the scope id plus a slug of the expected text. `id` sets the last segment of the id.
- `@goldn/core`: `.when(condition)` on a claim from `should` returns a new claim with the condition added. The description gets ` when <condition>`, and the id slug gets the condition. Repeated `.when()` calls merge their conditions with " and ". The id stays pinned if you set `id` on `should`.
- `@goldn/core`: only the last claim of a chain is a claim. A claim that you extend with `.when()` is not a claim. If you export it and a test refers to it, goldn reports a handle that is not a known claim. Do not pin an `id` on a base that you extend into two claims, because both claims get the same id.
- `@goldn/core`: the types `Expectation` and `ExpectationText` are new. `Scope` has a type parameter for its subject.

### Changed

- `@goldn/core`: `registeredClaims()` leaves out a claim that you extended with `.when()`.
- `@goldn/core`: `describe()` and `scope.describe()` infer the subject as a literal type. An editor shows the whole sentence of a claim when you hover over it.
- `scope.claim` and `claim` stay as the form for free text. Their description has no subject added.

## [0.4.0] - 2026-12-21

### Breaking

- `@goldn/core`: `claims(name, descriptions)` no longer exists. Use `describe` to open a scope, and `scope.claim` to declare a claim in it. To migrate, change `export const checkout = claims("checkout", { failedPayment: "…" })` to `const scope = describe("Checkout")` and `export const checkout = { failedPayment: scope.claim("…", { id: "failed-payment" }) }`. This keeps the id `checkout.failed-payment`. A scope adds its own id to the claims in it, so claims that you do not pin with `id` get new ids.
- `@goldn/core`: `isClaimPack` no longer exists. goldn now finds claims in any plain object that a claims file exports.

### Added

- `@goldn/core` adds `describe(description, { id? })`. It opens a scope, and the ids of the claims in it start with the scope id. `scope.claim(description, { id? })` takes the same arguments as `claim`. `scope.describe(…)` opens a scope in the scope, to any depth. Each level adds one segment to the id. A segment comes from the description, or from `id`. In a scope, `id` is one segment after the prefix. The types `Scope` and `ScopeOptions` are new. For a claim that is not in a scope, `claim(description, { id? })` works as before.
- goldn finds a claim in an exported plain object, one level deep: `export const checkoutClaims = { failedPayment: scope.claim("…") }`. A test refers to the member (`satisfies(checkoutClaims.failedPayment)`, `checkoutClaims["needs-quotes"]`). A default-exported plain object works too (`export default { … }`).

### Changed

- `handleKey(file, exportName, member?)` and the `handles` map of `Adapter.discover`: a member key now stands for a claim in any exported plain object, not only for a pack.
- `Claim` in `@goldn/core` has a type parameter for the description: `Claim<D extends string = string>`. `claim` and `scope.claim` infer the description as a literal type, so an editor shows it when you hover over a claim. `satisfies` in `@goldn/vitest` returns that literal for one claim without a title, and the title when you pass a literal one. Code that uses `Claim` without a parameter does not change.

## [0.3.0] - 2026-12-21

### Breaking

- `@goldn/vitest`: `satisfies` now returns the test title. It no longer wraps a test function, and the `satisfies(claim, fn)` wrapper no longer exists. To migrate, change `it(title, satisfies(c, fn))` to `it(satisfies(c), fn)`. To keep your own title, write `it(satisfies(c, title), fn)`.
- `@goldn/vitest`: `satisfies()` is an error anywhere except as the first argument of `it(...)` or `test(...)`. This includes `describe(...)`, `.each` and `.for`. goldn does not support `it.each`, `test.each`, `it.for` and `test.for` yet.
- `@goldn/vitest`: the reporter no longer writes `claimIds`. goldn no longer cross-checks claim ids at run time for Vitest. goldn matches a result to its declaration by the file and the full title. The optional `claimIds` field of the results file format still exists in `@goldn/core` for other adapters.
- `@goldn/core`: `Evidence` has a required `durationMs`, which comes from the result of the test. Code that builds `Evidence` objects must set it.
- `goldn coverage` prints a different report. A claim is `covered` or `uncovered`. The report has no reason lines, no test states and no summary of statuses that a static run cannot report. `goldn evidence` also prints a different layout (see Added). Update any script that parses the text.

### Added

- `satisfies(claims, title?)` takes an optional second argument, a string literal. When you pass it, goldn uses it as the test title and generates no title.
- For an array of claims, the generated title joins the descriptions with " and ". Each description after the first starts with a lowercase letter. Example: `An approved payment marks the order as paid and a declined payment marks the order as failed`.
- `titleOfClaims(claims)` in `@goldn/core` builds the generated title. Adapters use it.
- A generated title is an error when another claim has the same description. In that case goldn cannot distinguish the test from a test that passes the other claim at run time. Give `satisfies()` an explicit title.
- `goldn coverage` and `goldn evidence` accept `--verbose`.
- Reports group claims by claims file, in the style of Vitest. Each file has one line, for example `✔ src/checkout.claim.ts (3 claims) 4ms`. Below it, the report lists only the claims that need attention. A summary follows (`Claim Files`, `Claims`, `Start at`, `Duration`). `--verbose` lists every claim with its tests. `goldn evidence` shows how long the tests of each file took. `goldn coverage` runs no tests and shows no times.
- `@goldn/core` adds `ClaimReport.file` (the claims file that declared the claim), the `claimFiles` input of `buildReport`, and `claimSites(claim)`. `claimSites(claim)` returns the files on the call stack where the code called `claim()`. goldn attributes a claim to the claims file that called `claim()`. A claims file that imports another claims file does not take its claims.
- You can use a member of a namespace import as a claim handle: `import * as claims from "./checkout.claim.ts"`, then `satisfies(claims.failedPayment, …)` and `claims.failedPayment.description`. goldn still rejects namespaces from packages, type-only namespace imports, computed element access (`claims[name]`) and shadowed namespaces.
- You can use a default export as a claim handle. Write `export default claim(…)` in the claims file. Then write `import failed from "./checkout.claim.ts"` in the test. `import { default as failed }` and `claims.default` also work. goldn keys a default export by its module (`<claims file>#default`), whatever the local name.
- `@goldn/core` adds `claims(name, descriptions)`, which declares a pack of claims: `export const checkoutClaims = claims("checkout", { failedPayment: "A failed payment leaves the order unpaid" })`. Each id is `<name>.<key kebab-cased>` (`checkout.failed-payment`), so rewording a description does not change the id. A test references a key: `satisfies(checkoutClaims.failedPayment, …)`. For a key that is not an identifier, write `checkoutClaims["needs-quotes"]`. You can also reference a key through a default export or a namespace import (`all.checkoutClaims.failedPayment`). Destructuring a pack is a local declaration, and goldn rejects it.
- `@goldn/core` adds `handleKey(file, exportName, member?)`. It builds the keys of the `handles` map that goldn passes to `Adapter.discover`. An exported claim keeps `<file>#<export>`. A pack member gets its own key that cannot equal the key of an export. For example, the export `a.b` never aliases key `b` of pack `a`. Custom adapters should build lookup keys with `handleKey`. goldn also accepts literal bracket access (`ns["x"]`) for namespace members.
- `@goldn/cli` ships its own README (commands, exit codes, report layout and `@goldn/cli/api`) instead of a copy of the main README. The `@goldn/core` and `@goldn/vitest` READMEs now hold their API reference. The main README keeps the guide and an overview of the supported adapters.

## [0.2.0] - 2026-12-21

First release of `@goldn/cli`. It has no `0.1.0`.

### Breaking

- In `Adapter.discover(root, handles)`, `handles` now maps each `<claims file>#<export>` key to the claim (`{ id, description }`). Before, it mapped the key to the claim id. Custom adapters must read `.id` from the value.
- Claim files import `claim` from `@goldn/core`. The CLI package has no claim API. Its only export is `@goldn/cli/api`.

### Added

- `@goldn/cli` adds the `goldn` command. It has two subcommands: `coverage` (static, runs no tests) and `evidence` (analyzes the results files that your test runs write). It also has `--claim`, `--cwd` and per-command `--help`. It requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`, because it loads your `*.claim.ts` files with the built-in TypeScript support of Node.
- You can use `<handle>.description` of an imported claim handle as the title of a test or `describe`. The title then always matches its claim.
- goldn reports a `duplicate-test-title` error when tests of one file share a full title and at least one of them declares a claim. goldn matches results by title, so none of those tests counts as evidence. This also applies to a test without `satisfies` and to two claims with the same description that you use as titles.

## [0.1.0] - 2026-12-21

First release of `@goldn/core` and `@goldn/vitest`. Both declare `engines.node` as `^22.18.0 || ^24.0.0 || >=26.0.0`.

- `@goldn/core`: the claim API (`claim`, `deriveClaimId`, claim validation and serialization), the claim registry and claim-to-test graph, evidence and claim status evaluation, and results files.
- `@goldn/vitest`: `satisfies`, static discovery of declarations, and a reporter that writes results files.
