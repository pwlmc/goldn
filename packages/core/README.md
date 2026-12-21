# @goldn/core

The framework-neutral core of [goldn](https://github.com/pwlmc/goldn). It has the claim API your `*.claim.ts` files import. It also has the claim registry, the claim-to-test graph, evidence and claim status evaluation. Adapters and tooling build on these. It does not run tests.

Most projects want the [`@goldn/cli`](https://www.npmjs.com/package/@goldn/cli) package for the command, and use `@goldn/core` only to write claims. Use the rest of this package to write your own framework adapter or tooling.

```sh
npm install @goldn/core
```

## Writing claims

A claims file (`*.claim.ts`) uses these exports. The claim API is also available without the engine from `@goldn/core/spec`. For a walk-through with an example project, see the [Guide](https://github.com/pwlmc/goldn#guide).

```ts
import { claim, describe } from "@goldn/core";

// A scope. The ids are `checkout.successful-payment` and `checkout.failed-payment`.
const checkout = describe("Checkout");

export const checkoutClaims = {
  successfulPayment: checkout.claim("An approved payment marks the order as paid", { id: "successful-payment" }),
  failedPayment: checkout.claim("A declined payment marks the order as failed", { id: "failed-payment" }),
};

// A scope in a scope. The id is `checkout.payments.refund`.
export const refund = checkout.describe("Payments").claim("A paid order can be refunded", { id: "refund" });

// A claim that is not in a scope, with an id that you choose.
export const startup = claim("The app starts without errors", { id: "app.startup" });
```

| Export                                  | Description                                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `describe(description, options?)`       | Opens a scope (`options: { id? }`). Returns a `Scope` with the methods `claim` and `describe`. The id of each claim in the scope starts with the scope id.  |
| `scope.claim(description, options?)`    | Declares a claim in the scope. It takes the same arguments as `claim`.                                                                                      |
| `scope.describe(description, options?)` | Opens a scope in the scope. Scopes nest to any depth.                                                                                                       |
| `claim(description, options?)`          | Declares one claim that is not in a scope (`options: { id? }`), registers it, and returns the `Claim` handle `{ id, description }`.                         |
| `deriveClaimId(description)`            | Slug of the description: lowercase words joined by `-`, max 80 chars, `claim-` prefix if it does not start with a letter.                                   |
| `isClaimId(s)`                          | Whether `s` is a claim id: dot-separated lowercase kebab-case segments, for example `checkout.successful-payment`.                                           |

### Claim ids

- A scope adds one segment to the ids of its claims. The segment is `deriveClaimId(description)` of the scope, or the `id` that you pass. A scope in a scope adds one more segment.
- A claim derives its last segment from its description, or uses the `id` that you pass. In a scope, `id` is one segment after the scope prefix. For a claim that is not in a scope, `id` is the full id.
- If you reword a description that goes into an id, the id changes. Pass `{ id }` to keep the id stable.
- goldn reports a duplicate id, or an id that is not valid, as a diagnostic.

### Exports

Export a claim by name, or as the default export (`export default claim(…)`). To export several claims, put them in one plain object: `export const checkoutClaims = { … }` or `export default { … }`. A test refers to a claim in an object as `checkoutClaims.failedPayment`. goldn finds claims one level deep in an exported plain object. It does not look inside nested objects, arrays or class instances.

## Claim tooling

| Export                                      | Description                                                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registeredClaims()`                        | Snapshot of the claims registered in this process.                                                                                                               |
| `claimSites(claim)`                         | The files on the call stack of the call that declared the claim (`claim()` or `scope.claim()`), innermost first. Discovery uses it to tell which claims file declared a claim. Empty when unknown. |
| `handleKey(file, exportName, member?)`      | The key of a claim handle in the `handles` map that goes to `Adapter.discover`. It is `<file>#<export>`. For a claim in an exported object, it is a key that can never equal an export's. |
| `validateClaim(u)`                          | Structural validation. It collects all errors.                                                                                                                   |
| `claimsToJson(claims)`, `claimsFromJson(u)` | Serialize / parse claims.                                                                                                                                        |
| `titleOfClaims(claims)`                     | The test title for a list of claims: the descriptions joined with " and ". Each description after the first starts with a lowercase letter, unless its first word has another capital letter (`API`). Adapters use it for `satisfies`. |
| `CLAIM_ID_PATTERN`                          | The regular expression behind `isClaimId`.                                                                                                                       |

Types: `Claim`, `ClaimId`, `ClaimOptions`, `Json`, `Scope`, `ScopeOptions`, `SpecError`.

## Engine

| Export                                                                                                 | Description                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `buildRegistry(sets)`                                                                                  | Registry of claims. It reports invalid and duplicate claims as diagnostics.                                               |
| `resolveDeclarations(registry, decls)`                                                                 | Drops unknown claim references and dedupes repeated ones, with diagnostics.                                               |
| `selectClaims(registry, selection)`                                                                    | Selects by claim ids (all claims when absent).                                                                            |
| `collectEvidence(decls, results)`                                                                      | Pairs declarations with execution results.                                                                                |
| `serializeResults(results)`, `parseResults(text)`, `mergeResults(results)`                             | Write a `ResultsFile` as JSON. Parse one (`Either` of message or results). Merge by `testId` (failed > passed > skipped). |
| `evaluateClaim(claim, decls, evidence)`, `buildReport({ claims, declarations, results, diagnostics, claimFiles? })` | Compute claim status and the full `Report`. `claimFiles` maps a claim id to the claims file that declared it.             |

Types: `Registry`, `Declaration`, `ExecutionResult`, `ResultsFile`, `Evidence`, `ClaimStatus`, `ClaimReport`, `Report`, `Selection`, `Diagnostic`.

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
