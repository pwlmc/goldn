# @goldn/cli

The `goldn` command. [goldn](https://github.com/pwlmc/goldn) is a specification system and evidence analyzer.

```sh
npm install @goldn/cli @goldn/core   # @goldn/core is the claim API your *.claim.ts files import
npm install @goldn/vitest            # a framework adapter (currently Vitest)
```

goldn requires Node `^22.18.0 || ^24.0.0 || >=26.0.0`, because it loads your `*.claim.ts` files with the TypeScript support built into Node.

See the [Guide](https://github.com/pwlmc/goldn/blob/main/docs/guide.md) for a walk-through of the workflow.

## Commands

```sh
goldn coverage [--claim <id>]... [--verbose] [--cwd <dir>]
goldn evidence [paths...] [--claim <id>]... [--verbose] [--cwd <dir>]
goldn --help
```

- `goldn coverage` discovers claims and declarations.
- `goldn evidence` reads results files, merges them and prints the report.
- `--claim <id>` (repeatable) restricts the report to those claims. `--cwd <dir>` is the project root (default: the current directory). All paths are relative to it.

goldn finds claims in `**/*.claim.{ts,mts,js,mjs}` and tests in `**/*.{test,spec}.*`.

For what each claim status means, see [Statuses](https://github.com/pwlmc/goldn/tree/main/packages/core#statuses). To run `goldn evidence` over parallel CI jobs, see [CI](https://github.com/pwlmc/goldn/blob/main/docs/ci.md).

The [`@goldn/core`](https://github.com/pwlmc/goldn/tree/main/packages/core#readme) README documents the `Adapter` type.

MIT
