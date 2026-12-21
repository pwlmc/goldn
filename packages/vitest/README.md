# @goldn/vitest

The [Vitest](https://vitest.dev) adapter for [goldn](https://github.com/pwlmc/goldn). Requires `vitest` >= 3.

```sh
npm install @goldn/core @goldn/vitest   # @goldn/core is the claim API your *.claim.ts files import
```

## Link a test to a claim

```ts
import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { successfulPayment } from "./checkout.claim.ts";

describe("checkout", () => {
  it(
    "pays an approved order",
    satisfies(successfulPayment, () => {
      // ...
    }),
  );
});
```

`satisfies` takes a claim handle, or an array of them, and declares that the test is responsible for it. A passing test is evidence for the claim, not proof. A claim's description can be the test title, so the two cannot drift apart:

```ts
it(
  successfulPayment.description, // the same title as the claim, kept in sync
  satisfies(successfulPayment, () => {
    // ...
  }),
);
```

Tests in one file need distinct full titles (`describe` titles plus the test title), because results are matched to declarations by title. Tests that share one raise a `duplicate-test-title` error when at least one of them declares a claim, and none of them counts as evidence. A test without `satisfies` counts too, because its result would merge into the declared test's. Two claims with the same description used as titles collide this way.

## Static discovery

`goldn coverage` finds declarations statically, without running your tests, so a claim reference must be one it can resolve. Claims must be passed as handles that are:

- named or default imports from a relative claims module: `import { failedPayment } from "./checkout.claim.ts"`, `import failedPayment from "./checkout.claim.ts"`;
- members of a namespace import of one: `import * as checkout from "./checkout.claim.ts"`, then `checkout.failedPayment`;
- keys of an imported claim pack made with `claims(name, { … })`: `checkoutClaims.failedPayment`, `checkout.checkoutClaims.failedPayment`, or `checkoutClaims["needs-quotes"]` for a key that is not an identifier (a bracket key must be a string literal).

Local references (including a destructured pack key), package-imported, type-only and shadowed ones are rejected. The module must be a `*.claim.ts` file, because those are the files goldn loads: a re-export from one (`barrel.claim.ts`) resolves, but a barrel such as `index.ts` is not loaded, so handles imported through it are reported as unknown claim handles.

Test and `describe` titles must be string literals or the `description` of such a handle (`it(failedPayment.description, satisfies(failedPayment, …))`). Anything else raises an `unresolvable-declaration` diagnostic.

## Write results files

Add the reporter to your Vitest config. Each Vitest process writes one results file, which `goldn evidence` reads:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { reporters: ["default", "@goldn/vitest/reporter"] },
});
```

By default the file is `goldn-results/vitest-<pid>.json` under the Vitest root. Set `outputFile` to choose the path, for example one file per CI shard:

```ts
reporters: ["default", ["@goldn/vitest/reporter", { outputFile: `goldn-results/${process.env.GOLDN_SHARD}.json` }]],
```

For a complete CI setup, see [CI](https://github.com/pwlmc/goldn#ci) in the main README.

## API

| Export                           | Description                                                                                                                                                 |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `satisfies(handles, fn)`         | Wraps a test body and declares responsibility for one claim handle or an array of them. Validates the handles when the test is collected. Never proves a claim. |
| `vitestAdapter`                  | The `Adapter` that discovers `satisfies` declarations statically (`discover` only; it does not run tests). `goldn` uses it.                                  |
| `@goldn/vitest/reporter`         | The reporter (default export). Option `{ outputFile?: string }`, relative to the Vitest root; default `goldn-results/vitest-<pid>.json`. A pid is only unique on one machine, so set `outputFile` for separate CI jobs. |

The reporter records every test (`testId` is the module path relative to the Vitest root, `::`, and the full name joined by ` > `, plus the claim ids the test actually passed to `satisfies`) and writes a `ResultsFile` at the end of the run.

See the [guide](https://github.com/pwlmc/goldn#guide) in the main README for the full workflow.

MIT
