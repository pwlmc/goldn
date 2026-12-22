# Guide

This guide follows the example project in [`examples/checkout`](../examples/checkout). To set up your own project first, see [Installation](../README.md#installation). Every option of the `goldn` command is in [`@goldn/cli`](../packages/cli/README.md).

## Writing claims

A claims file states what must be true. Use `describe` to open a scope. Then use `should` to state what the subject must do, and `when` to add a condition. This is [`examples/checkout/src/checkout.claim.ts`](../examples/checkout/src/checkout.claim.ts):

```ts
import { describe } from "@goldn/core";

const checkout = describe("Checkout");

export const checkoutClaims = {
  successfulPayment: checkout
    .should("mark the order as paid")
    .when("the payment is approved"),
  failedPayment: checkout
    .should("mark the order as failed")
    .when("the payment is declined"),
  totalFormatting: checkout.should(
    "format order totals as dollars with two decimals",
  ),
  refund: checkout
    .should("refund the order")
    .when("the order is paid")
    .when("a refund is requested"),
};
```

Each claim in the `checkout` scope has an id that starts with `checkout.`. You can nest scopes further. The id of the `retryPayment` claim below starts with `checkout.payments.`:

```ts
const checkout = describe("Checkout");
const payments = checkout.describe("Payments");

export const paymentsClaims = {
  retryPayment: payments.should("retry the payment").when("the payment fails"),
};
```

The full claims API is in [`@goldn/core`](../packages/core/README.md#writing-claims).

## Satisfying claims

In your tests, declare which claims each test satisfies. How you do this depends on your test framework (see [Adapters](../README.md#adapters)).

This example is the Vitest test [`examples/checkout/src/checkout.test.ts`](../examples/checkout/src/checkout.test.ts). It uses `satisfies` from [`@goldn/vitest`](../packages/vitest/README.md):

```ts
import { describe, expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { checkoutClaims } from "./checkout.claim.ts";
import { newOrder, processPayment } from "./checkout.ts";

describe("checkout", () => {
  it(
    satisfies(
      [checkoutClaims.successfulPayment, checkoutClaims.failedPayment],
      "Checkout processes approved and declined payments",
    ),
    () => {
      const paid = processPayment(newOrder("o-1", 1999), "approved");
      expect(paid.status).toBe("paid");

      const failed = processPayment(newOrder("o-2", 1999), "declined");
      expect(failed.status).toBe("failed");
    },
  );

  it.skip(satisfies(checkoutClaims.totalFormatting), () => {
    expect(true).toBe(true);
  });
});
```

## Coverage

Run `goldn coverage` to check which claims have tests:

```sh
npx goldn coverage --cwd examples/checkout

goldn coverage (static analysis: no tests were run)

  ○ src/checkout.claim.ts (4 claims)
    ○ uncovered Checkout should refund the order when the order is paid and a refund is requested (checkout.refund-the-order-when-the-order-is-paid-and-a-refund-is-requested)

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 3 covered (4)
    Start at  20:55:29
    Duration  86ms
```

In this example, no test satisfies the refund claim, so it is uncovered. The skipped test still covers the totals claim, because `goldn coverage` reads your test files and does not run them. The command shows only that tests exist.

For evidence, run your tests first, then run `goldn evidence`.

## Evidence

To collect evidence, first run your tests.

This example runs Vitest. The goldn reporter writes the results:

```sh
cd examples/checkout
npx vitest run   # the goldn reporter writes goldn-results/vitest-<pid>.json
```

Run all your test types in this step, for example unit, integration, e2e and visual regression tests. Each test runner needs a goldn reporter (see [Adapters](../README.md#adapters)).

When all tests finish, run `goldn evidence` to read the results:

```sh
npx goldn evidence --cwd examples/checkout

goldn evidence

  ○ src/checkout.claim.ts (4 claims) 1ms
    ◌ inconclusive Checkout should format order totals as dollars with two decimals (checkout.format-order-totals-as-dollars-with-two-decimals)
       · skipped tests: src/checkout.test.ts::checkout > Checkout should format order totals as dollars with two decimals
     └─ (vitest) ↓ checkout > Checkout should format order totals as dollars with two decimals [inconclusive] src/checkout.test.ts
    ○ uncovered Checkout should refund the order when the order is paid and a refund is requested (checkout.refund-the-order-when-the-order-is-paid-and-a-refund-is-requested)
       · no test declares this claim

 Claim Files  1 uncovered (1)
      Claims  1 uncovered | 1 inconclusive | 2 passed (4)
    Start at  20:55:31
    Duration  82ms
```

Unlike `goldn coverage`, `goldn evidence` uses the results of your test runs. It sets each claim to `passed`, `failed` or `inconclusive`. Without results, claims that have tests stay `declared`, and claims without tests stay `uncovered`. For the meaning of each status, see [Statuses](../packages/core/README.md#statuses). To collect results from parallel CI jobs, see [CI](../packages/vitest/README.md#ci).
