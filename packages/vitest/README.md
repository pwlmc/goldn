# @goldn/vitest

The [Vitest](https://vitest.dev) adapter for [goldn](https://github.com/pwlmc/goldn).

## Installation

### Install the packages

```sh
npm install --save-dev @goldn/core @goldn/vitest   # @goldn/core is the claim API your *.claim.ts files import
```

### Add the reporter

Add the reporter to your Vitest config. Each Vitest process writes one results file, which `goldn evidence` reads:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { reporters: ["default", "@goldn/vitest/reporter"] },
});
```

By default the file is `goldn-results/vitest-<pid>.json` under the Vitest root. Set `outputFile` to choose another path. For one file per CI job, see [CI](#ci).

## Link a test to a claim

```ts
import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { checkoutClaims } from "./checkout.claim.ts";

describe("checkout", () => {
  it(satisfies(checkoutClaims.failedPayment), () => {
    // ...
  });
});
```

`satisfies(claims, title?)` returns the title of the test. It declares that the test is responsible for one claim or for an array of claims.

- For one claim, the title is the description of the claim, as written.
- For an array, the title joins the descriptions with " and ". Each description after the first starts with a lowercase letter: `Checkout should mark the order as paid when the payment is approved and checkout should mark the order as failed when the payment is declined`.
- Builder claims repeat the subject, so give an explicit title for two or more claims: `satisfies([a, b], "Checkout processes approved and declined payments")`.
- With the optional second argument, that string is the title and goldn generates nothing: `it(satisfies(checkoutClaims.failedPayment, "Declined payments fail the order"), () => { ... })`. The title must be a string literal.

The modifiers `it.only`, `it.skip` and `it.todo` work as usual, and so does `test(...)`.

> **Note:** `it.each`, `test.each`, `it.for` and `test.for` are not supported yet. A row has no identity of its own in the results, so goldn cannot tell whether every row ran. `satisfies()` in these calls is an error.

## CI

Configure Vitest with the goldn reporter. Name the output file after something unique to each CI job or shard (a shard index, a job id or a matrix key). Then artifacts from different jobs never overwrite each other:

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";

const shard = process.env.GOLDN_SHARD ?? "local"; // set per CI job, e.g. the matrix key

export default defineConfig({
  test: {
    reporters: [
      "default",
      ["@goldn/vitest/reporter", { outputFile: `goldn-results/${shard}.json` }],
    ],
  },
});
```

Without `outputFile`, the reporter writes `goldn-results/vitest-<pid>.json` under the Vitest project root. A pid is unique only on one machine. Use the default for parallel processes on one host. Set `outputFile` for separate CI jobs.

GitHub Actions example: test shards upload their results. A final job downloads them and runs `goldn evidence`.

```yaml
test:
  strategy:
    matrix:
      shard: [1, 2, 3]
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: npm ci
    - run: npx vitest run --shard=${{ matrix.shard }}/3
      env:
        GOLDN_SHARD: shard-${{ matrix.shard }}
      continue-on-error: true # goldn evidence decides the outcome from the results
    - uses: actions/upload-artifact@v4
      with:
        name: goldn-results-${{ matrix.shard }}
        path: goldn-results/

report:
  needs: test
  if: always()
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: npm ci
    - uses: actions/download-artifact@v4
      with:
        pattern: goldn-results-*
        path: goldn-results # one subdirectory per artifact
    - run: npx goldn evidence goldn-results
```

`goldn evidence` scans directories recursively, so per-shard subdirectories work as they are. goldn merges the results of one test that appear in several files (retries, duplicates across shards). Any failure wins, otherwise any pass, otherwise the skip.

## Static discovery

`goldn coverage` finds declarations without running your tests. It reads each test file with the TypeScript compiler. It finds `it(satisfies(<claims>, <optional title literal>), fn)` and `test(...)`, with any modifier, inside `describe` blocks whose titles are string literals. goldn matches the result of a test to its declaration by the file and the full title (`describe title > test title`).

A claim reference must be one of these:

- A named or default import from a relative claims module: `import { refund } from "./checkout.claim.ts"`, `import refund from "./checkout.claim.ts"`.
- A member of a namespace import of such a module: `import * as c from "./checkout.claim.ts"`, then `c.refund`.
- A member of an imported object of claims. The object is a plain object that holds claims (`export const checkoutClaims = { … }` or `export default { … }`). Write `checkoutClaims.failedPayment` or `c.checkoutClaims.failedPayment`. Write `checkoutClaims["needs-quotes"]` for a name that is not an identifier. A bracket name must be a string literal.

goldn rejects:

- local references, including a claim that you take out of an object by destructuring.
- imports from packages and type-only imports.
- shadowed names.

The module must be a claims file, because goldn loads only claims files. A re-export from one (`barrel.claim.ts`) resolves. A barrel such as `index.ts` is not loaded, so goldn reports claims imported through it as unknown claim handles.

Discovery raises an error diagnostic in these cases:

- **Same description.** goldn refuses a generated title when another claim has the same description. goldn could not tell a test that passes the other claim at run time apart from this one. Give `satisfies()` an explicit title as the second argument.
- **Duplicate title (`duplicate-test-title`).** Two tests in one file have the same full title. This applies to plain tests too. A plain test would merge its result with the declared test. Use distinct titles. For a declared test, give `satisfies()` an explicit title.
- **`satisfies()` in the wrong place.** Use `satisfies()` only as the first argument of `it(...)` or `test(...)`. In `describe(...)`, `.each`, `.for` and the removed wrapper form `satisfies(claim, fn)`, it is an error.
- **Unresolvable declaration (`unresolvable-declaration`).** A claim reference does not follow the rules above, or a `describe` title or an explicit test title is not a string literal.

## API

| Export                      | Description                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `satisfies(claims, title?)` | Returns the test title for one claim handle or an array of them (see above). It validates the handles when Vitest collects the test. It never proves a claim.                                                            |
| `vitestAdapter`             | The `Adapter` that finds `satisfies` declarations statically. It has `discover` only and does not run tests. The `goldn` command uses it.                                                                                |
| `@goldn/vitest/reporter`    | The reporter (default export). Option `{ outputFile?: string }`, relative to the Vitest root. Default: `goldn-results/vitest-<pid>.json`. A pid is unique only on one machine, so set `outputFile` for separate CI jobs. |

MIT
