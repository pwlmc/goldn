# @goldn/core

The framework-neutral core of [goldn](https://github.com/pwlmc/goldn).

Most projects want the [`@goldn/cli`](https://www.npmjs.com/package/@goldn/cli) package for the command, and use `@goldn/core` only to write claims. Use the rest of this package to write your own framework adapter or tooling.

```sh
npm install @goldn/core
```

## Writing claims

```ts
import { claim, describe } from "@goldn/core";

const checkout = describe("Checkout");

// should/when claims
export const checkoutClaims = {
  successfulPayment: checkout
    .should("mark the order as paid")
    .when("the payment is approved"),
  failedPayment: checkout
    .should("mark the order as failed")
    .when("the payment is declined"),
  refund: checkout
    .describe("Payments")
    .should("refund the order")
    .when("the order is paid")
    .when("a refund is requested"),
};

// free-text claim in a scope
export const invariant = checkout.claim("Totals never go below zero", {
  id: "non-negative-total",
});

// free-text claim outside a scope
export const startup = claim("The app starts without errors", {
  id: "app.startup",
});
```

| Export                               | Description                                                                                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `describe(subject, options?)`        | Opens a scope (`options: { id? }`). Returns a `Scope` with the methods `should`, `claim` and `describe`. The id of each claim in the scope starts with the scope id.                           |
| `scope.describe(subject, options?)`  | Opens a scope in the scope. Scopes nest to any depth, and the text of each scope adds to the subject.                                                                                          |
| `scope.should(expected)`             | Declares a claim `<subject> should <expected>`. Returns an `Expectation`. Call `.when(condition)` on it to add a condition.                                                                    |
| `expectation.when(condition)`        | Returns a new claim with the condition added. Repeated calls merge the conditions with " and ". The claim that you call it on leaves the registry, so refer to the last claim of a chain only. |
| `scope.claim(description, options?)` | Declares a claim with free text in the scope. It takes the same arguments as `claim`.                                                                                                          |
| `claim(description, options?)`       | Declares one claim that is not in a scope (`options: { id? }`), registers it, and returns the `Claim` handle `{ id, description }`.                                                            |
| `deriveClaimId(description)`         | Slug of the description: lowercase words joined by `-`, max 80 characters, `claim-` prefix if it does not start with a letter.                                                                 |
| `isClaimId(s)`                       | Whether `s` is a claim id: dot-separated lowercase kebab-case segments, for example `checkout.successful-payment`.                                                                             |

### Exports

Export a claim by name, or as the default export (`export default claim(…)`). To export several claims, put them in one plain object: `export const checkoutClaims = { … }` or `export default { … }`. A test refers to a claim in an object as `checkoutClaims.failedPayment`. goldn finds claims one level deep in an exported plain object. It does not look inside nested objects, arrays or class instances.

### Statuses

| Status         | Meaning                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `uncovered`    | No test declares the claim.                                                                                                           |
| `declared`     | Tests declare it, but no execution result exists for them.                                                                            |
| `inconclusive` | A result exists but is not usable: skipped, or runtime claim ids disagree with the declaration (even if the runner reported failure). |
| `failed`       | Matched evidence includes a failure.                                                                                                  |
| `passed`       | All declared tests reported and passed: evidence, not proof.                                                                          |

A result has runtime claim ids only if the adapter reports them (the optional `claimIds` field of a result). The Vitest reporter does not report them.

## Writing an adapter

An adapter connects a test framework to goldn. The `Adapter` type is `{ name, discover }`:

- `discover(root, handles)` statically finds the tests that declare claims and returns their `Declaration`s plus any `Diagnostic`s. It never runs tests.
- `handles` maps `<claims file>#<export>` (built with `handleKey`) to the claim that export holds. A claim in an exported object has its own key. Resolve a test's claim reference to a key through its actual import binding, never by bare name.
- Test execution happens in your own CI processes: a reporter for your framework writes a `ResultsFile` (`serializeResults`), which `goldn evidence` reads. A test's `testId` is `<file>::<full test name>`.

[`@goldn/vitest`](https://github.com/pwlmc/goldn/tree/main/packages/vitest#readme) is the reference implementation.

MIT
