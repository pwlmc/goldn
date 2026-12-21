<p align="center">
    <a href="https://github.com/pwlmc/goldn" target="_blank" rel="noopener noreferrer">
      <img src="assets/goldn-logo-md.png" alt="goldn logo" width="180">
    </a>
</p>

<h1 align="center">goldn</h1>

<p align="center">
Oracle-Driven Development for the AI era.
</p>

<br />

## Idea

Let agents write your code and tests, while keeping everything auditable by humans.

goldn is a specification system and evidence analyzer. A claims file (`*.claim.ts`) is
the oracle: it states what must be true and what evidence would establish it.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the claims (requirements, written in TypeScript close to the code).
- Agents generate tests and code. Both are committed, but the claims are the source of truth.

goldn does not run tests: your CI runs them, possibly in many parallel processes or shards.
A reporter in each process writes a results file, and goldn analyzes those files and reports
how much evidence supports each claim.

## Install

Packages:

```sh
npm install @goldn/cli @goldn/core   # the `goldn` command, and the claim API your *.claim.ts files import
npm install @goldn/vitest            # the Vitest adapter (works with vitest >= 3)
```

To work on goldn itself, or to run the example project, build the packages once after `npm ci`:

```sh
npm ci
npm run build
```

Skill (for agents), via the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

## Tutorial

Please check the example project in [`examples/checkout`](examples/checkout).

### Coverage

Check which claims have tests by running `goldn coverage`:

```sh
npx goldn coverage --cwd examples/checkout

goldn coverage (static analysis: no tests were run)

  ○ src/checkout.claim.ts (4 claims)
    ○ uncovered A paid order can be refunded (a-paid-order-can-be-refunded)

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 3 covered (4)
    Start at  15:40:10
    Duration  83ms
```

This command doesn't run your tests. It statically analyzes the codebase to find the
tests (evidence) for each claim, and it fails if any claim is uncovered.

Like Vitest, the report has one line per file, here the claims file that defines the claims. A file
that has a problem is followed by the claims that need attention, and nothing else: the output above
shows that, of 4 claims in total, one is uncovered. Add `--verbose` to list every claim with its tests:

```sh
npx goldn coverage --cwd examples/checkout --verbose

goldn coverage (static analysis: no tests were run)

  ○ src/checkout.claim.ts (4 claims)
    ✔ covered An approved payment marks the order as paid (an-approved-payment-marks-the-order-as-paid)
     └─ (vitest) checkout > pays an approved order src/checkout.test.ts
    ✔ covered A declined payment marks the order as failed (checkout.failed-payment)
     └─ (vitest) checkout > pays an approved order src/checkout.test.ts
    ✔ covered Order totals are formatted as dollars with two decimals (order-totals-are-formatted-as-dollars-with-two-decimals)
     └─ (vitest) checkout > formats totals src/checkout.test.ts
    ○ uncovered A paid order can be refunded (a-paid-order-can-be-refunded)

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 3 covered (4)
    Start at  15:40:11
    Duration  87ms
```

### Evidence

`goldn coverage` is a weak check: it only shows that tests exist. For real evidence, run
your tests first and then run `goldn evidence`. The example below runs `vitest` to produce
the results and then generates the report:

```sh
(cd examples/checkout && npx vitest run)   # the goldn reporter writes goldn-results/vitest-<pid>.json
npx goldn evidence --cwd examples/checkout

goldn evidence

  ○ src/checkout.claim.ts (4 claims) 1ms
    ◌ inconclusive Order totals are formatted as dollars with two decimals (order-totals-are-formatted-as-dollars-with-two-decimals)
       · skipped tests: src/checkout.test.ts::checkout > formats totals
     └─ (vitest) ↓ checkout > formats totals [inconclusive] src/checkout.test.ts
    ○ uncovered A paid order can be refunded (a-paid-order-can-be-refunded)
       · no test declares this claim

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 1 inconclusive | 2 passed (4)
    Start at  15:42:08
    Duration  81ms
```

The icon of a file is the worst status among its claims, and its time is how long the tests behind its
claims took (a test that backs several claims of the file counts once). The two passed claims are left
out, as in `goldn coverage`; `--verbose` lists them with their tests.

Unlike `goldn coverage`, `goldn evidence` uses the execution results of your test runs to assess
each claim as `passed`, `failed` or `inconclusive`. Without results, claims that have tests stay
`declared` and claims without tests stay `uncovered`. See [Statuses](#statuses) for what each
claim status means.

### Writing claims

Claims from `examples/checkout/src/checkout.claim.ts`:

```ts
import { claim } from "@goldn/core";

export const successfulPayment = claim(
  "An approved payment marks the order as paid",
);

export const failedPayment = claim(
  "A declined payment marks the order as failed",
  {
    id: "checkout.failed-payment", // optional: pin the id so rewording the description keeps it
  },
);
```

Related claims can be grouped into a pack with `claims(name, { key: description })`. It returns the claims by key,
and each id is `<name>.<key kebab-cased>`, so rewording a description never changes its id:

```ts
import { claims } from "@goldn/core";

export const checkoutClaims = claims("checkout", {
  successfulPayment: "An approved payment marks the order as paid", // id: checkout.successful-payment
  failedPayment: "A declined payment marks the order as failed", // id: checkout.failed-payment
});
```

A test references a key of the pack: `satisfies(checkoutClaims.failedPayment, …)`.

### Satisfying claims

A test satisfying them, from `examples/checkout/src/checkout.test.ts`:

```ts
import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { failedPayment, successfulPayment } from "./checkout.claim.ts";
import { newOrder, processPayment } from "./checkout.ts";

it(
  "pays an approved order",
  satisfies([successfulPayment, failedPayment], () => {
    const paid = processPayment(newOrder("o-1", 1999), "approved");
    expect(paid.status).toBe("paid");

    expect(processPayment(newOrder("o-2", 1999), "declined").status).toBe(
      "failed",
    );
  }),
);
```

A claim's description can also be the test title, so the two cannot drift apart:

```ts
it(
  successfulPayment.description,
  satisfies(successfulPayment, () => {
    // ...
  }),
);
```

## CLI

The binary is `goldn` (`npx goldn <command>`). goldn never runs tests.

```sh
goldn coverage [--claim <id>]... [--verbose] [--cwd <dir>]            # static analysis: claims vs `satisfies` declarations
goldn evidence [paths...] [--claim <id>]... [--verbose] [--cwd <dir>] # analyze results files
goldn --help                                                          # also `goldn <command> --help`
```

- `goldn coverage` discovers claims and declarations; no results are read. Each claim is `covered` (a test declares it) or `uncovered`, and the report lists its tests without any run state, since nothing ran. Exit `1` if any claim is `uncovered` or an error diagnostic was raised, else `0`.
- `goldn evidence` reads results files, merges them and reports. `paths` are files or directories (directories are scanned recursively for `*.json`); default is `goldn-results` under the root. Exit `1` if any claim is `failed` or `uncovered` or an error diagnostic was raised, else `0`. Finding no results files at all raises the error diagnostic `invalid-results`. The report is still printed: claims that have tests stay `declared` and claims without tests stay `uncovered`.
- `--claim <id>` (repeatable) restricts the report to those claims; `--cwd <dir>` is the project root (default: process cwd); all paths are relative to it.
- Both reports group claims by the claims file that defines them: one line per file (`✔ src/checkout.claim.ts (3 claims) 4ms`), then only the claims that need attention (`uncovered` for `coverage`; anything but `passed` for `evidence`). `--verbose` lists every claim with its tests. A summary like Vitest's closes the report: `Claim Files`, `Claims`, `Start at` and `Duration` (how long goldn took, not your tests). `evidence` shows how long each file's tests took; `coverage` runs nothing, so it has no per-file times.
- Usage errors exit `2`.

Claims are found in `**/*.claim.{ts,mts,js,mjs}`; tests in `**/*.{test,spec}.*`.

### Statuses

| Status         | Meaning                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `uncovered`    | No test declares the claim.                                                                                                           |
| `declared`     | Tests declare it, but no execution result was reported for them.                                                                      |
| `inconclusive` | A result exists but is not usable: skipped, or runtime claim ids disagree with the declaration (even if the runner reported failure). |
| `failed`       | Matched evidence includes a failure.                                                                                                  |
| `passed`       | All declared tests reported and passed: evidence, not proof.                                                                          |

## CI

Configure Vitest with the goldn reporter and key the output file by something unique to each CI job or shard (a shard index, job id or matrix key), so artifacts from different jobs never overwrite each other:

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

const shard = process.env.GOLDN_SHARD ?? "local"; // set per CI job, e.g. the matrix key

export default defineConfig({
  test: {
    reporters: [
      "default",
      ["@goldn/vitest/reporter", { outputFile: `goldn-results/${shard}.json` }],
    ],
  },
});
```

Without `outputFile` the reporter writes `goldn-results/vitest-<pid>.json` under the Vitest project root. A pid is only unique on one machine, so use it for parallel processes on a single host and set `outputFile` for separate CI jobs.

GitHub Actions example: test shards upload their results, and a final job downloads them and runs the report.

```yaml
test:
  strategy:
    matrix:
      shard: [1, 2, 3]
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: npm ci
    - run: npx vitest run --shard=${{ matrix.shard }}/3
      env:
        GOLDN_SHARD: shard-${{ matrix.shard }}
      continue-on-error: true # goldn evidence decides the outcome from the results
    - uses: actions/upload-artifact@v4
      with:
        name: goldn-results-${{ matrix.shard }}
        path: goldn-results/

report:
  needs: test
  if: always()
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: npm ci
    - uses: actions/download-artifact@v4
      with:
        pattern: goldn-results-*
        path: goldn-results # one subdirectory per artifact
    - run: npx goldn evidence goldn-results
```

`goldn evidence` scans directories recursively, so per-shard subdirectories work as they are. Results of one test found in several files (retries, duplicates across shards) are merged: any failure wins, otherwise any pass, otherwise the skip.

## API

### `@goldn/core`: claims

The claim-authoring API. Every `*.claim.ts` file imports it from `@goldn/core`. It is also available without the engine from `@goldn/core/spec`.

| Export                                      | Description                                                                                                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claim(description, options?)`              | Declares a claim (`options: { id? }`), registers it, and returns the `Claim` handle `{ id, description }`. The id defaults to `deriveClaimId(description)`. |
| `claims(name, descriptions)`                | Declares a pack of claims: one claim per key, with the id `<name>.<key kebab-cased>`. Returns them by key, typed by the keys.                               |
| `registeredClaims()`                        | Snapshot of the claims registered in this process.                                                                                                          |
| `deriveClaimId(description)`                | Slug of the description: lowercase words joined by `-`, max 80 chars, `claim-` prefix if it does not start with a letter.                                   |
| `isClaimId(s)`, `CLAIM_ID_PATTERN`          | Explicit claim ids: dot-separated lowercase kebab-case segments, e.g. `checkout.successful-payment`.                                                        |
| `validateClaim(u)`                          | Structural validation; accumulates all errors.                                                                                                              |
| `claimsToJson(claims)`, `claimsFromJson(u)` | Serialize / parse claims.                                                                                                                                   |

Types: `Claim`, `ClaimId`, `ClaimOptions`, `Json`, `SpecError`.

### `@goldn/vitest`

| Export               | Description                                                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `satisfies(ids, fn)` | Wraps a test body and declares responsibility for one claim handle or an array of them. Validates handles when the test is collected. Never proves a claim. |
| `vitestAdapter`      | `Adapter` that discovers `satisfies` declarations statically (`discover` only; it does not run tests).                                                      |

Reporter: `@goldn/vitest/reporter` default export, options `{ outputFile?: string }` (relative to the Vitest root; default `goldn-results/vitest-<pid>.json`). It records every test (`testId` = module path relative to the Vitest root `::` full name joined by `>`, plus claim ids) and writes a `ResultsFile` at the end of the run.

Declarations are found statically. Claims must be passed as handles that are named or default imports from a relative claims module (`import { failedPayment } from "./checkout.claim.ts"`, `import failedPayment from "./checkout.claim.ts"`) or members of a namespace import of one (`import * as checkout from "./checkout.claim.ts"`, then `checkout.failedPayment`), or keys of an imported claim pack (`checkoutClaims.failedPayment`, `checkoutClaims["needs-quotes"]`, `checkout.checkoutClaims.failedPayment`); a bracket key must be a string literal. Local (including a destructured pack key), package-imported, type-only or shadowed references are rejected. The module must be a `*.claim.ts` file, because those are the files goldn loads: a re-export from one (`barrel.claim.ts`) resolves, but a barrel such as `index.ts` is not loaded, so handles imported through it are reported as unknown claim handles. Test and `describe` titles must be string literals or the `description` of such a handle (`it(failedPayment.description, satisfies(failedPayment, …))`). Anything else raises an `unresolvable-declaration` diagnostic.

Tests of one file need distinct full titles (the `describe` titles plus the test title), because results are matched to declarations by title. Tests that share one raise a `duplicate-test-title` error when at least one of them declares a claim, and none of them counts as evidence. A test without `satisfies` counts too, because its result would merge into the declared test's. Two claims with the same description used as titles collide this way.

### `@goldn/core`: engine

The framework-neutral engine. It also exports the claim API listed above.

| Export                                                                                                 | Description                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `buildRegistry(sets)`                                                                                  | Registry of claims; reports invalid and duplicate claims as diagnostics.                                                  |
| `resolveDeclarations(registry, decls)`                                                                 | Drops unknown claim references and dedupes repeated ones, with diagnostics.                                               |
| `selectClaims(registry, selection)`                                                                    | Selects by claim ids (all claims when absent).                                                                            |
| `collectEvidence(decls, results)`                                                                      | Pairs declarations with execution results.                                                                                |
| `serializeResults(results)`, `parseResults(text)`, `mergeResults(results)`                             | Write a `ResultsFile` as JSON; parse one (`Either` of message or results); merge by `testId` (failed > passed > skipped). |
| `evaluateClaim(claim, decls, evidence)`, `buildReport({ claims, declarations, results, diagnostics })` | Compute claim status and the full `Report`.                                                                               |

Types: `Registry`, `Declaration`, `ExecutionResult`, `ResultsFile`, `Evidence`, `ClaimStatus`, `ClaimReport`, `Report`, `Selection`, `Diagnostic`, and `Adapter` — the interface a framework integration implements (`name` + `discover`).

### `@goldn/cli/api`

The programmatic API behind the `goldn` binary.

`analyze({ root, selection, adapters, results })` runs the analysis pipeline over already-collected `ExecutionResult`s (an empty array gives the static view). It returns a lazy task: nothing executes until you call `.run()`, which resolves to a result that is either an error message or a `Report`.

```ts
import { vitestAdapter } from "@goldn/vitest";
import { analyze, formatHuman } from "@goldn/cli/api";

const result = await analyze({
  root: "examples/checkout",
  selection: {}, // or { claimIds: [...] }
  adapters: [vitestAdapter],
  results: [], // ExecutionResult[], e.g. from parseResults
}).run();

result.match(
  (error) => console.error(`goldn: ${error}`), // e.g. unknown claim id
  (report) => console.log(formatHuman(report)), // report.claims[].status, report.summary, report.diagnostics
);
```

`formatHuman(report)` (the `evidence` output), `formatCoverage(report)` (the `coverage` output), `parseArgs(argv)` and `main(argv)` back the `goldn` binary.

## Skill

See [`skills/goldn/SKILL.md`](skills/goldn/SKILL.md). Ask your agent:

- Existing code with tests: "use goldn to write the claims for `src/magic.ts`".
- New code: "use goldn: write the claims for X first, then tests, then implementation".

## License

See [LICENSE](LICENSE).
