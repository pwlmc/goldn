# @goldn/core

The framework-neutral engine of [goldn](https://github.com/pwlmc/goldn): claims, the claim-to-test graph, evidence, and claim status evaluation. It does not run tests.

Most projects want the [`@goldn/cli`](https://www.npmjs.com/package/@goldn/cli) package instead. Install `@goldn/core` to write your own framework adapter or tooling.

```sh
npm install @goldn/core
```

## Exports

- `claim(description, options?)`, `claims(name, descriptions)`, `deriveClaimId`, `handleKey`, `isClaimId`, `validateClaim`, `claimsToJson`, `claimsFromJson`: the claim API. It is also available from `@goldn/core/spec` without the engine.
- `buildRegistry`, `resolveDeclarations`, `selectClaims`: the claim registry and the claim-to-test graph.
- `collectEvidence`, `evaluateClaim`, `buildReport`: evidence and claim statuses (`uncovered`, `declared`, `inconclusive`, `failed`, `passed`).
- `serializeResults`, `parseResults`, `mergeResults`: the results file written by test reporters and read by `goldn evidence`.
- The `Adapter` type: what a framework integration implements (`name` and `discover`).

See the [main README](https://github.com/pwlmc/goldn#api) for the full API.

MIT
