# @goldn/cli

The `goldn` command and its programmatic API. [goldn](https://github.com/pwlmc/goldn) is a specification system and evidence analyzer: claims say what must be true, tests declare which claims they are responsible for, and goldn reports how much evidence supports each claim. It never runs your tests.

```sh
npm install @goldn/cli @goldn/core   # @goldn/core is the claim API your *.claim.ts files import
npm install @goldn/vitest            # a framework adapter (currently Vitest)
```

Requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`: your `*.claim.ts` files are loaded with Node's built-in TypeScript support.

See the [guide](https://github.com/pwlmc/goldn#guide) for a walk-through of the workflow.

## Commands

```sh
goldn coverage [--claim <id>]... [--verbose] [--cwd <dir>]            # static analysis: claims vs `satisfies` declarations
goldn evidence [paths...] [--claim <id>]... [--verbose] [--cwd <dir>] # analyze results files
goldn --help                                                          # also `goldn <command> --help`
```

- `goldn coverage` discovers claims and declarations; no results are read. Each claim is `covered` (a test declares it) or `uncovered`, and the report lists its tests without any run state, since nothing ran. Exit `1` if any claim is `uncovered` or an error diagnostic was raised, else `0`.
- `goldn evidence` reads results files, merges them and reports. `paths` are files or directories (directories are scanned recursively for `*.json`); default is `goldn-results` under the root. Exit `1` if any claim is `failed` or `uncovered` or an error diagnostic was raised, else `0`. Finding no results files at all raises the error diagnostic `invalid-results`. The report is still printed: claims that have tests stay `declared` and claims without tests stay `uncovered`. Results of one test found in several files (retries, duplicates across shards) are merged: any failure wins, otherwise any pass, otherwise the skip.
- `--claim <id>` (repeatable) restricts the report to those claims; `--cwd <dir>` is the project root (default: process cwd); all paths are relative to it.
- Usage errors exit `2`.

Claims are found in `**/*.claim.{ts,mts,js,mjs}`; tests in `**/*.{test,spec}.*`.

For what each claim status means, see [Statuses](https://github.com/pwlmc/goldn#statuses). To run `goldn evidence` over parallel CI jobs, see [CI](https://github.com/pwlmc/goldn#ci).

## Report layout

Both reports group claims by the claims file that defines them: one line per file (`✔ src/checkout.claim.ts (3 claims) 4ms`), then only the claims that need attention (`uncovered` for `coverage`; anything but `passed` for `evidence`). `--verbose` lists every claim with its tests.

A summary like Vitest's closes the report: `Claim Files`, `Claims`, `Start at` and `Duration` (how long goldn took, not your tests). `evidence` shows how long each file's tests took, counting a test once even when it backs several of the file's claims; `coverage` runs nothing, so it has no per-file times.

## Programmatic API: `@goldn/cli/api`

The API behind the `goldn` binary.

| Export                                | Description                                                                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `analyze(input)`                      | Runs the analysis pipeline over already-collected `ExecutionResult`s (an empty array gives the static view). Returns a lazy task that resolves to a `Report`. |
| `loadResults(root, paths)`            | Reads results files and directories (recursively; default `goldn-results`) and merges them. Returns a lazy task of `{ results, diagnostics }`: a bad file becomes an `invalid-results` diagnostic and the rest are used. |
| `formatHuman(report, options?)`       | The `evidence` output. `options`: `color`, `verbose`, `startedAt` (epoch ms) and `durationMs`, which add the `Start at` and `Duration` lines.            |
| `formatCoverage(report, options?)`    | The `coverage` output, with the same options.                                                                                                            |
| `parseArgs(argv)`, `main(argv, io?)`  | Argument parsing and the whole command, resolving to the exit code.                                                                                      |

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

The `Report` and `Adapter` types are documented in [`@goldn/core`](https://github.com/pwlmc/goldn/tree/main/packages/core#readme).

MIT
