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

`satisfies` takes a claim handle, or an array of them, and declares that the test is responsible for it. A passing test is evidence for the claim, not proof. Handles must be named imports from a relative `*.claim.ts` module, and test titles must be string literals, because `goldn coverage` finds them by static analysis.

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
