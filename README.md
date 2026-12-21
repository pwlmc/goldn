<p align="center">
    <a href="https://github.com/pwlmc/goldn" target="_blank" rel="noopener noreferrer">
      <img src="assets/goldn-logo-md.png" alt="goldn logo" width="180">
    </a>
</p>

<h1 align="center">goldn</h1>

<p align="center">
Oracle-Driven Development for the AI era.
</p>

<p align="center">
  <a href="#installation">Installation</a> |
  <a href="#guide">Guide</a> |
  <a href="#adapters">Adapters</a> |
  <a href="#license">License</a>
</p>

<br />

## Idea

Let agents write your code and tests, while keeping everything auditable by humans.

goldn is a specification system and evidence analyzer. A claims file (`*.claim.ts`) is
the oracle: it states what must be true.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the claims (requirements, written in TypeScript close to the code).
- Agents generate tests and code. You commit both, but the claims are the source of truth.

goldn does not run tests: your CI runs them, possibly in many parallel processes or shards.
A reporter in each process writes a results file, and goldn analyzes those files and reports
how much evidence supports each claim.

## Installation

Install the goldn skill for your agents with the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

Ask your agent to configure the project for goldn:

> Use goldn to configure this project.

The agent installs the packages and adds the goldn reporter to your test runner. To do this yourself, install the packages and add the reporter (for Vitest, see [Write results files](packages/vitest/README.md#write-results-files)):

```sh
npm install @goldn/cli @goldn/core   # the command and the claim API
npm install @goldn/vitest            # the Vitest adapter
```

After the agent configures the project, write your first claims. Ask your agent:

- For existing code with tests: "use goldn to write the claims for `src/magic.ts`".
- For new code: "use goldn: write the claims for X first, then tests, then implementation".

The [Guide](#guide) explains claims, tests and reports in more detail.

## Guide

This guide follows the example project in [`examples/checkout`](examples/checkout). Every option of the `goldn` command is in [`@goldn/cli`](packages/cli/README.md).

### Writing claims

A claims file states what must be true. This is [`examples/checkout/src/checkout.claim.ts`](examples/checkout/src/checkout.claim.ts):

```ts
import { claims } from "@goldn/core";

export const checkout = claims("checkout", {
  successfulPayment: "An approved payment marks the order as paid",
  failedPayment: "A declined payment marks the order as failed",
  totalFormatting: "Order totals are formatted as dollars with two decimals",
  refund: "A paid order can be refunded",
});
```

`claims(name, descriptions)` returns one claim for each key. The id of a claim is `<name>.<key in kebab-case>`, for example `checkout.failed-payment`. If you reword a description, the id does not change.

For a single claim, use `claim(description, { id? })`. Without `id`, goldn derives the id from the description.

The full claims API is in [`@goldn/core`](packages/core/README.md#writing-claims).

### Satisfying claims

In your tests, declare which tests satisfy which claims. How you do this depends on your test framework (see [Adapters](#adapters)).

This example is the Vitest test [`examples/checkout/src/checkout.test.ts`](examples/checkout/src/checkout.test.ts). It uses `satisfies` from [`@goldn/vitest`](packages/vitest/README.md):

```ts
import { describe, expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { checkout } from "./checkout.claim.ts";
import { newOrder, processPayment } from "./checkout.ts";

describe("checkout", () => {
  it(satisfies([checkout.successfulPayment, checkout.failedPayment]), () => {
    const paid = processPayment(newOrder("o-1", 1999), "approved");
    expect(paid.status).toBe("paid");

    const failed = processPayment(newOrder("o-2", 1999), "declined");
    expect(failed.status).toBe("failed");
  });

  it.skip(satisfies(checkout.totalFormatting), () => {
    expect(true).toBe(true);
  });
});
```

### Coverage

Run `goldn coverage` to check which claims have tests:

```sh
npx goldn coverage --cwd examples/checkout

goldn coverage (static analysis: no tests were run)

  ○ src/checkout.claim.ts (4 claims)
    ○ uncovered A paid order can be refunded (checkout.refund)

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 3 covered (4)
    Start at  17:20:15
    Duration  89ms
```

In this example, `checkout.refund` is uncovered because no test satisfies it. The skipped test still covers `checkout.total-formatting`, because `goldn coverage` reads your test files and does not run them. It only shows that tests exist.

For evidence, run your tests first, then run `goldn evidence`.

### Evidence

To collect evidence, first run your tests.

This example runs Vitest. The goldn reporter writes the results:

```sh
cd examples/checkout
npx vitest run   # the goldn reporter writes goldn-results/vitest-<pid>.json
```

Run all your test types in this step, for example unit, integration, e2e and visual regression tests. Each test runner needs a goldn reporter (see [Adapters](#adapters)).

When all tests finish, run `goldn evidence` to read the results:

```sh
npx goldn evidence --cwd examples/checkout

goldn evidence

  ○ src/checkout.claim.ts (4 claims) 1ms
    ◌ inconclusive Order totals are formatted as dollars with two decimals (checkout.total-formatting)
       · skipped tests: src/checkout.test.ts::checkout > Order totals are formatted as dollars with two decimals
     └─ (vitest) ↓ checkout > Order totals are formatted as dollars with two decimals [inconclusive] src/checkout.test.ts
    ○ uncovered A paid order can be refunded (checkout.refund)
       · no test declares this claim

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 1 inconclusive | 2 passed (4)
    Start at  17:20:16
    Duration  88ms
```

Unlike `goldn coverage`, `goldn evidence` uses the results of your test runs. It sets each claim to `passed`, `failed` or `inconclusive`. Without results, claims that have tests stay `declared`, and claims without tests stay `uncovered`. For the meaning of each status, see [Statuses](packages/core/README.md#statuses). To collect results from parallel CI jobs, see [CI](packages/vitest/README.md#ci).

## Adapters

An adapter connects a test framework to goldn. It finds which tests declare which claims, and a reporter writes the results of each test run to a results file. goldn does not run your tests, so the adapter is all that ties it to a framework.

- [Vitest](packages/vitest/README.md)

## License

See [LICENSE](LICENSE).
