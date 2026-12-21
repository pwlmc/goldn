# @goldn/cli

The `goldn` command and its programmatic API. [goldn](https://github.com/pwlmc/goldn) is a specification system and evidence analyzer. Claims say what must be true. Tests declare which claims they are responsible for. goldn reports how much evidence supports each claim. It never runs your tests.

```sh
npm install @goldn/cli @goldn/core   # @goldn/core is the claim API your *.claim.ts files import
npm install @goldn/vitest            # a framework adapter (currently Vitest)
```

Requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`. goldn loads your `*.claim.ts` files with the TypeScript support built into Node.

See the [guide](https://github.com/pwlmc/goldn#guide) for a walk-through of the workflow.

## Commands

```sh
goldn coverage [--claim <id>]... [--verbose] [--cwd <dir>]            # static analysis: claims vs `satisfies` declarations
goldn evidence [paths...] [--claim <id>]... [--verbose] [--cwd <dir>] # analyze results files
goldn --help                                                          # also `goldn <command> --help`
```

- `goldn coverage` discovers claims and declarations. It reads no results. Each claim is `covered` (a test declares it) or `uncovered`. The report lists its tests without any run state, because nothing ran. It exits `1` if a claim is `uncovered` or if it raised an error diagnostic. Otherwise it exits `0`.
- `goldn evidence` reads results files, merges them and prints the report. `paths` are files or directories. goldn scans a directory recursively for `*.json`. The default is `goldn-results` under the root. It exits `1` if a claim is `failed` or `uncovered`, or if it raised an error diagnostic. Otherwise it exits `0`. If it finds no results file, it raises the error diagnostic `invalid-results`. It still prints the report: claims that have tests stay `declared` and claims without tests stay `uncovered`. goldn merges the results of one test that it finds in several files (retries, duplicates across shards). Any failure wins, otherwise any pass, otherwise the skip.
- `--claim <id>` (repeatable) restricts the report to those claims. `--cwd <dir>` is the project root (default: the current directory). All paths are relative to it.
- Usage errors exit `2`.

goldn finds claims in `**/*.claim.{ts,mts,js,mjs}` and tests in `**/*.{test,spec}.*`.

For what each claim status means, see [Statuses](https://github.com/pwlmc/goldn/tree/main/packages/core#statuses). To run `goldn evidence` over parallel CI jobs, see [CI](https://github.com/pwlmc/goldn/tree/main/packages/vitest#ci).

## Report layout

Both reports group claims by the claims file that defines them. Each file has one line (`✔ src/checkout.claim.ts (3 claims) 4ms`). Only the claims that need attention follow (`uncovered` for `coverage`, anything but `passed` for `evidence`). `--verbose` lists every claim with its tests.

A summary like the one in Vitest closes the report: `Claim Files`, `Claims`, `Start at` and `Duration` (how long goldn took, not your tests). `evidence` shows how long the tests of each file took. It counts a test once, even when the test backs several claims of the file. `coverage` runs nothing, so it has no per-file times.

## Programmatic API: `@goldn/cli/api`

The API behind the `goldn` binary.

| Export                                | Description                                                                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `analyze(input)`                      | Runs the analysis pipeline over already-collected `ExecutionResult`s (an empty array gives the static view). Returns a lazy task that resolves to a `Report`. |
| `loadResults(root, paths)`            | Reads results files and directories (recursively, default `goldn-results`) and merges them. Returns a lazy task of `{ results, diagnostics }`. A bad file becomes an `invalid-results` diagnostic, and goldn uses the rest. |
| `formatHuman(report, options?)`       | The `evidence` output. `options`: `color`, `verbose`, `startedAt` (epoch ms) and `durationMs`, which add the `Start at` and `Duration` lines.            |
| `formatCoverage(report, options?)`    | The `coverage` output, with the same options.                                                                                                            |
| `parseArgs(argv)`                     | Parses command-line arguments. Returns an `Either` of an error message or a `Command`.                                                                   |
| `main(argv, io?)`                     | Runs the whole command and resolves to the exit code. `io` replaces stdout, stderr, the working directory, the adapters, color and the clock.            |

Types: `AnalyzeInput`, `LoadedResults`, `Io`, `Command`, `CoverageCommand`, `EvidenceCommand`.

`analyze({ root, selection, adapters, results })` returns a lazy task: nothing executes until you call `.run()`, which resolves to a result that is either an error message or a `Report`.

```ts
import { vitestAdapter } from "@goldn/vitest";
import { analyze, formatHuman } from "@goldn/cli/api";

const result = await analyze({
  root: "examples/checkout",
  selection: {}, // or { claimIds: [...] }
  adapters: [vitestAdapter],
  results: [], // ExecutionResult[], e.g. from loadResults
}).run();

result.match(
  (error) => console.error(`goldn: ${error}`), // e.g. unknown claim id
  (report) => console.log(formatHuman(report)), // report.claims[].status, report.summary, report.diagnostics
);
```

The [`@goldn/core`](https://github.com/pwlmc/goldn/tree/main/packages/core#readme) README documents the `Report` and `Adapter` types.

MIT
