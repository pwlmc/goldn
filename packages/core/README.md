# @goldn/core

The framework-neutral core of [goldn](https://github.com/pwlmc/goldn). It has the claim API your `*.claim.ts` files import. It also has the claim registry, the claim-to-test graph, evidence and claim status evaluation. Adapters and tooling build on these. It does not run tests.

Most projects want the [`@goldn/cli`](https://www.npmjs.com/package/@goldn/cli) package for the command, and use `@goldn/core` only to write claims. Use the rest of this package to write your own framework adapter or tooling.

```sh
npm install @goldn/core
```

## Writing claims

A claims file (`*.claim.ts`) uses these exports. The claim API is also available without the engine from `@goldn/core/spec`. For a walk-through with an example project, see the [Guide](https://github.com/pwlmc/goldn#guide).

```ts
import { claim, claims } from "@goldn/core";

// A group of claims: the ids are `checkout.successful-payment` and `checkout.failed-payment`.
export const checkout = claims("checkout", {
  successfulPayment: "An approved payment marks the order as paid",
  failedPayment: "A declined payment marks the order as failed",
});

// One claim with an id that you choose.
export const startup = claim("The app starts without errors", { id: "app.startup" });
```

| Export                         | Description                                                                                                                                                 |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claims(name, descriptions)`   | Declares claims in a group: one claim for each key. The id is `<name>.<key in kebab-case>`. Returns the claims by key, typed by the keys.                  |
| `claim(description, options?)` | Declares one claim (`options: { id? }`), registers it, and returns the `Claim` handle `{ id, description }`. The id defaults to `deriveClaimId(description)`. |
| `deriveClaimId(description)`   | Slug of the description: lowercase words joined by `-`, max 80 chars, `claim-` prefix if it does not start with a letter.                                   |
| `isClaimId(s)`                 | Whether `s` is a claim id: dot-separated lowercase kebab-case segments, for example `checkout.successful-payment`.                                           |

### Claim ids

- `claims(name, descriptions)` builds each id from the group name and the key. For example, the key `successfulPayment` becomes `successful-payment`, and `HTTPServer` becomes `http-server`. If you reword a description, the id does not change.
- `claim(description)` derives the id from the description. If you reword the description, you get a new id. Pass `{ id }` to keep the id stable.
- goldn reports a duplicate id, or a name or key that makes an invalid id, as a diagnostic.

### Exports

Export a claim or a group by name, or as the default export (`export default claims(…)`, `export default claim(…)`).

## Claim tooling

| Export                                      | Description                                                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registeredClaims()`                        | Snapshot of the claims registered in this process.                                                                                                               |
| `claimSites(claim)`                         | The files on the call stack of the `claim()` or `claims()` call, innermost first. Discovery uses it to tell which claims file declared a claim. Empty when unknown. |
| `isClaimPack(value)`                        | Whether `value` is an object returned by `claims()`.                                                                                                             |
| `handleKey(file, exportName, member?)`      | The key of a claim handle in the `handles` map passed to `Adapter.discover`: `<file>#<export>`, and for a pack member a key that can never equal an export's.   |
| `validateClaim(u)`                          | Structural validation. It collects all errors.                                                                                                                   |
| `claimsToJson(claims)`, `claimsFromJson(u)` | Serialize / parse claims.                                                                                                                                        |
| `titleOfClaims(claims)`                     | The test title for a list of claims: the descriptions joined with " and ". Each description after the first starts with a lowercase letter, unless its first word has another capital letter (`API`). Adapters use it for `satisfies`. |
| `CLAIM_ID_PATTERN`                          | The regular expression behind `isClaimId`.                                                                                                                       |

Types: `Claim`, `ClaimId`, `ClaimOptions`, `Json`, `SpecError`.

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
- `handles` maps `<claims file>#<export>` (built with `handleKey`) to the claim that export holds. A member of an exported claim pack has its own key. Resolve a test's claim reference to a key through its actual import binding, never by bare name.
- Test execution happens in your own CI processes: a reporter for your framework writes a `ResultsFile` (`serializeResults`), which `goldn evidence` reads. A test's `testId` is `<file>::<full test name>`.

[`@goldn/vitest`](https://github.com/pwlmc/goldn/tree/main/packages/vitest#readme) is the reference implementation.

MIT
