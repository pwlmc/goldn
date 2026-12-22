# CI

goldn does not run your tests. Your CI runs them, possibly in many parallel jobs or shards. A reporter in each test process writes a results file. A last job collects the files and runs `goldn evidence`.

## Results files

Name each results file after something unique to the CI job or shard (a shard index, a job id or a matrix key). Then artifacts from different jobs never overwrite each other.

The default name of a results file contains a pid. A pid is unique only on one machine. Use the default for parallel processes on one host. Set the output file for separate CI jobs. How you set it depends on your adapter. For Vitest, see [One results file per CI job](../packages/vitest/README.md#one-results-file-per-ci-job).

## Collect the results

Run all your types of test, for example unit, integration, e2e and visual regression tests. Each test runner needs a goldn reporter (see [Adapters](../README.md#adapters)). When all jobs finish, put the results files in one directory and run `goldn evidence` on it:

```sh
npx goldn evidence goldn-results
```

`goldn evidence` scans directories recursively, so per-shard subdirectories work as they are. goldn merges the results of one test that appear in several files (retries, duplicates across shards). Any failure wins, otherwise any pass, otherwise the skip.

## GitHub Actions

Test shards upload their results. A final job downloads them and runs `goldn evidence`. This example uses Vitest:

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
