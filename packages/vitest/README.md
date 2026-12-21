# @goldn/vitest

The [Vitest](https://vitest.dev) adapter for [goldn](https://github.com/pwlmc/goldn). Requires `vitest` >= 3.

```sh
npm install @goldn/core @goldn/vitest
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

`satisfies` takes a claim handle, or an array of them, and declares that the test is responsible for it. A passing test is evidence for the claim, not proof. Handles must be named or default imports from a relative `*.claim.ts` module, members of a namespace import of one (`import * as claims from "./checkout.claim.ts"`, then `claims.failedPayment`), or keys of a claim pack made with `claims(name, { … })` (`checkoutClaims.failedPayment`, or `checkoutClaims["needs-quotes"]` for a key that is not an identifier). Test titles must be string literals or the `description` of such a handle, because `goldn coverage` finds them by static analysis:

```ts
it(
  successfulPayment.description, // the same title as the claim, kept in sync
  satisfies(successfulPayment, () => {
    // ...
  }),
);
```

Tests in one file need distinct full titles (`describe` titles plus the test title). Tests that share one are reported as `duplicate-test-title` errors, and none of them counts as evidence, when at least one declares a claim. A test without `satisfies` counts too, and so do two claims with the same description used as titles.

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

See the [main README](https://github.com/pwlmc/goldn#readme) for the full workflow.

MIT
