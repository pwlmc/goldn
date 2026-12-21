# @goldn/core

The framework-neutral core of [goldn](https://github.com/pwlmc/goldn): the claim API your `*.claim.ts` files import, plus the claim registry, claim-to-test graph, evidence and claim status evaluation that adapters and tooling build on. It does not run tests.

Most projects want the [`@goldn/cli`](https://www.npmjs.com/package/@goldn/cli) package for the command, and use `@goldn/core` only to write claims. Use the rest of this package to write your own framework adapter or tooling.

```sh
npm install @goldn/core
```

## Writing claims

`claim`, `claims`, `deriveClaimId` and `isClaimId` are what a claims file uses. They are documented in the [main README](https://github.com/pwlmc/goldn#claims-api). The claim API is also available without the engine from `@goldn/core/spec`.

## Claim tooling

| Export                                      | Description                                                                                                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registeredClaims()`                        | Snapshot of the claims registered in this process.                                                                                                               |
| `claimSites(claim)`                         | The files on the call stack where `claim()` or `claims()` was called, innermost first. Discovery uses it to tell which claims file declared a claim. Empty when unknown. |
| `isClaimPack(value)`                        | Whether `value` is an object returned by `claims()`.                                                                                                             |
| `handleKey(file, exportName, member?)`      | The key of a claim handle in the `handles` map passed to `Adapter.discover`: `<file>#<export>`, and for a pack member a key that can never equal an export's.   |
| `validateClaim(u)`                          | Structural validation; accumulates all errors.                                                                                                                   |
| `claimsToJson(claims)`, `claimsFromJson(u)` | Serialize / parse claims.                                                                                                                                        |
| `CLAIM_ID_PATTERN`                          | The regular expression behind `isClaimId`.                                                                                                                       |

Types: `Claim`, `ClaimId`, `ClaimOptions`, `Json`, `SpecError`.

## Engine

| Export                                                                                                 | Description                                                                                                               |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `buildRegistry(sets)`                                                                                  | Registry of claims; reports invalid and duplicate claims as diagnostics.                                                  |
| `resolveDeclarations(registry, decls)`                                                                 | Drops unknown claim references and dedupes repeated ones, with diagnostics.                                               |
| `selectClaims(registry, selection)`                                                                    | Selects by claim ids (all claims when absent).                                                                            |
| `collectEvidence(decls, results)`                                                                      | Pairs declarations with execution results.                                                                                |
| `serializeResults(results)`, `parseResults(text)`, `mergeResults(results)`                             | Write a `ResultsFile` as JSON; parse one (`Either` of message or results); merge by `testId` (failed > passed > skipped). |
| `evaluateClaim(claim, decls, evidence)`, `buildReport({ claims, declarations, results, diagnostics, claimFiles? })` | Compute claim status and the full `Report`. `claimFiles` maps a claim id to the claims file that declared it.             |

Types: `Registry`, `Declaration`, `ExecutionResult`, `ResultsFile`, `Evidence`, `ClaimStatus`, `ClaimReport`, `Report`, `Selection`, `Diagnostic`.

For what each `ClaimStatus` means, see [Statuses](https://github.com/pwlmc/goldn#statuses) in the main README.

## Writing an adapter

An adapter connects a test framework to goldn. The `Adapter` type is `{ name, discover }`:

- `discover(root, handles)` statically finds the tests that declare claims and returns their `Declaration`s plus any `Diagnostic`s. It never runs tests.
- `handles` maps `<claims file>#<export>` (built with `handleKey`) to the claim that export holds; a member of an exported claim pack has its own key. Resolve a test's claim reference to a key through its actual import binding, never by bare name.
- Test execution happens in your own CI processes: a reporter for your framework writes a `ResultsFile` (`serializeResults`), which `goldn evidence` reads. A test's `testId` is `<file>::<full test name>`.

[`@goldn/vitest`](https://github.com/pwlmc/goldn/tree/main/packages/vitest#readme) is the reference implementation.

MIT
