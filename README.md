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

```sh
npm install @goldn/cli @goldn/core   # the `goldn` command, and the claim API your *.claim.ts files import
npm install @goldn/vitest            # the Vitest adapter (works with vitest >= 3)
```

| Package                                | What it is                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [`@goldn/cli`](packages/cli)           | The `goldn` command (`coverage`, `evidence`) and its programmatic API.                                              |
| [`@goldn/core`](packages/core)         | The claim API you write claims with, and the framework-neutral engine that adapters and tooling build on.           |
| [`@goldn/vitest`](packages/vitest)     | The Vitest adapter: `satisfies`, a reporter that writes results files, and static discovery of declarations.        |

To work on goldn itself, or to run the example project, build the packages once after `npm ci`:

```sh
npm ci
npm run build
```

Skill (for agents), via the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

## Guide

This guide follows the example project in [`examples/checkout`](examples/checkout). Every option of the `goldn` command is in the [`@goldn/cli` README](packages/cli/README.md).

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

## Statuses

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

## Claims API

What a `*.claim.ts` file uses. Everything is imported from `@goldn/core`, and also from `@goldn/core/spec` without the engine.

| Export                             | Description                                                                                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claim(description, options?)`     | Declares a claim (`options: { id? }`), registers it, and returns the `Claim` handle `{ id, description }`. The id defaults to `deriveClaimId(description)`. |
| `claims(name, descriptions)`       | Declares a pack of claims: one claim per key, with the id `<name>.<key kebab-cased>`. Returns them by key, typed by the keys.                               |
| `deriveClaimId(description)`       | Slug of the description: lowercase words joined by `-`, max 80 chars, `claim-` prefix if it does not start with a letter.                                   |
| `isClaimId(s)`, `CLAIM_ID_PATTERN` | Explicit claim ids: dot-separated lowercase kebab-case segments, e.g. `checkout.successful-payment`.                                                        |

Types: `Claim`, `ClaimId`, `ClaimOptions`.

A claim can be exported by name or as the default export (`export default claim(…)`, `export default claims(…)`). The rest of `@goldn/core`, such as the registry, evidence and reports, is documented in the [package README](packages/core/README.md).

## Adapters

An adapter connects a test framework to goldn: it finds which tests declare which claims, and a reporter writes the results of each test run to a results file. goldn does not run your tests, so the adapter is all that ties it to a framework.

### Vitest

[`@goldn/vitest`](packages/vitest) (Vitest 3 or later) provides:

- `satisfies(claim, fn)`, which links a test to the claim it is responsible for (see [Satisfying claims](#satisfying-claims));
- a reporter, `@goldn/vitest/reporter`, which writes a results file per Vitest process (see [CI](#ci));
- static discovery of those declarations, used by `goldn coverage` and `goldn evidence`.

The rules for how a test may reference a claim, the reporter options and the exports are in the [`@goldn/vitest` README](packages/vitest/README.md). To support another framework, implement the `Adapter` type from `@goldn/core` ([how](packages/core/README.md#writing-an-adapter)).

## Skill

See [`skills/goldn/SKILL.md`](skills/goldn/SKILL.md). Ask your agent:

- Existing code with tests: "use goldn to write the claims for `src/magic.ts`".
- New code: "use goldn: write the claims for X first, then tests, then implementation".

## License

See [LICENSE](LICENSE).
