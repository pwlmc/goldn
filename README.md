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

<p align="center">
  <a href="#installation">Installation</a> |
  <a href="#guide">Guide</a> |
  <a href="#claims-api">Claims API</a> |
  <a href="#adapters">Adapters</a> |
  <a href="#skill">Skill</a> |
  <a href="#license">License</a>
</p>

## Idea

Let agents write your code and tests, while keeping everything auditable by humans.

goldn is a specification system and evidence analyzer. A claims file (`*.claim.ts`) is
the oracle: it states what must be true and what evidence would establish it.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the claims (requirements, written in TypeScript close to the code).
- Agents generate tests and code. You commit both, but the claims are the source of truth.

goldn does not run tests: your CI runs them, possibly in many parallel processes or shards.
A reporter in each process writes a results file, and goldn analyzes those files and reports
how much evidence supports each claim.

## Installation

```sh
npm install @goldn/cli @goldn/core   # the `goldn` command, and the claim API your *.claim.ts files import
npm install @goldn/vitest            # the Vitest adapter
```

Skill (for agents), via the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

## Guide

This guide follows the example project in [`examples/checkout`](examples/checkout). Every option of the `goldn` command is in the [`@goldn/cli` README](packages/cli/README.md).

### Writing claims

A claims file states what must be true. This is `examples/checkout/src/checkout.claim.ts`:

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

### Satisfying claims

A test declares the claims it is responsible for. This is `examples/checkout/src/checkout.test.ts`:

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

`satisfies` returns the test title. For one claim, the title is the description of the claim. For an array, goldn joins the descriptions with "and". The first test above has this title:

```
An approved payment marks the order as paid and a declined payment marks the order as failed
```

To choose the title yourself, pass it as the second argument: `satisfies(checkout.failedPayment, "Declined payments fail the order")`. The rules for tests are in the [`@goldn/vitest` README](packages/vitest/README.md).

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

This command does not run your tests. It reads the test files and finds the tests (evidence) for each claim. It exits with code 1 if a claim is uncovered.

The report has one line for each claims file. After a file that has a problem, it lists only the claims that need attention. Here, one of 4 claims is uncovered. Add `--verbose` to list every claim with its tests:

```sh
npx goldn coverage --cwd examples/checkout --verbose

goldn coverage (static analysis: no tests were run)

  ○ src/checkout.claim.ts (4 claims)
    ✔ covered An approved payment marks the order as paid (checkout.successful-payment)
     └─ (vitest) checkout > An approved payment marks the order as paid and a declined payment marks the order as failed src/checkout.test.ts
    ✔ covered A declined payment marks the order as failed (checkout.failed-payment)
     └─ (vitest) checkout > An approved payment marks the order as paid and a declined payment marks the order as failed src/checkout.test.ts
    ✔ covered Order totals are formatted as dollars with two decimals (checkout.total-formatting)
     └─ (vitest) checkout > Order totals are formatted as dollars with two decimals src/checkout.test.ts
    ○ uncovered A paid order can be refunded (checkout.refund)

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 3 covered (4)
    Start at  17:20:15
    Duration  85ms
```

### Evidence

`goldn coverage` is a weak check: it shows only that tests exist. For real evidence, run your tests first. Then run `goldn evidence`. The example below runs `vitest` to write the results. Then it makes the report:

```sh
(cd examples/checkout && npx vitest run)   # the goldn reporter writes goldn-results/vitest-<pid>.json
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

The icon of a file is the worst status among its claims. Its time is how long the tests behind its claims took. A test that backs several claims of the file counts once. The report leaves out the two passed claims. `--verbose` lists them with their tests:

```sh
npx goldn evidence --cwd examples/checkout --verbose

goldn evidence

  ○ src/checkout.claim.ts (4 claims) 1ms
    ✔ passed An approved payment marks the order as paid (checkout.successful-payment)
     └─ (vitest) ✔ checkout > An approved payment marks the order as paid and a declined payment marks the order as failed [passed] src/checkout.test.ts
    ✔ passed A declined payment marks the order as failed (checkout.failed-payment)
     └─ (vitest) ✔ checkout > An approved payment marks the order as paid and a declined payment marks the order as failed [passed] src/checkout.test.ts
    ◌ inconclusive Order totals are formatted as dollars with two decimals (checkout.total-formatting)
       · skipped tests: src/checkout.test.ts::checkout > Order totals are formatted as dollars with two decimals
     └─ (vitest) ↓ checkout > Order totals are formatted as dollars with two decimals [inconclusive] src/checkout.test.ts
    ○ uncovered A paid order can be refunded (checkout.refund)
       · no test declares this claim

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 1 inconclusive | 2 passed (4)
    Start at  17:20:16
    Duration  87ms
```

Unlike `goldn coverage`, `goldn evidence` uses the results of your test runs. It sets each claim to `passed`, `failed` or `inconclusive`. Without results, claims that have tests stay `declared`, and claims without tests stay `uncovered`. For the meaning of each status, see [Statuses](packages/core/README.md#statuses). To run `goldn evidence` over parallel CI jobs, see [CI](packages/vitest/README.md#ci).

## Claims API

A `*.claim.ts` file imports these functions from `@goldn/core`.

| Export                         | Description                                                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claims(name, descriptions)`   | Declares claims in a group: one claim for each key. The id is `<name>.<key in kebab-case>`. Returns the claims by key.                            |
| `claim(description, options?)` | Declares one claim (`options: { id? }`) and returns the `Claim` handle `{ id, description }`. Without `id`, the id comes from the description.    |

The full API is in the [`@goldn/core` README](packages/core/README.md).

## Adapters

An adapter connects a test framework to goldn. It finds which tests declare which claims, and a reporter writes the results of each test run to a results file. goldn does not run your tests, so the adapter is all that ties it to a framework.

- [Vitest](packages/vitest/README.md)

## Skill

See [`skills/goldn/SKILL.md`](skills/goldn/SKILL.md). Ask your agent:

- Existing code with tests: "use goldn to write the claims for `src/magic.ts`".
- New code: "use goldn: write the claims for X first, then tests, then implementation".

## License

See [LICENSE](LICENSE).
