# Manual installation

This document lists every step to set up goldn in a project by hand. The recommended setup uses the goldn skill and your own agent (see [Quick start](../README.md#quick-start)). Use these steps if you do not use an agent.

## 1. Install the packages

Install the command and the claim API:

```sh
npm install --save-dev @goldn/cli @goldn/core
```

Then install the adapter for each test framework that your project uses. The README of each adapter starts with an installation section. Follow it. See [Adapters](../README.md#adapters) for the list.

## 2. Configure the reporters

goldn does not run your tests. A reporter in each test runner writes a results file for each test run, and `goldn evidence` reads those files.

Configure the reporters according to the stack of your project. Each test runner needs its own reporter, and each adapter documents its setup. Find your test runner in [Adapters](../README.md#adapters), and follow the reporter setup in the installation section of its README. For Vitest, see [`@goldn/vitest`](../packages/vitest/README.md#installation).

## 3. Ignore the results files

Add the output directory of your reporters to `.gitignore`. The Vitest reporter writes to `goldn-results/` by default:

```
goldn-results/
```

## 4. Check the setup

Run `goldn coverage`:

```sh
npx goldn coverage
```

The command reads your claims files and test files. It does not run any test. A project that has no claims yet shows 0 claims, and the command exits with code 0.

## 5. Write your first claims

Create a claims file (`*.claim.ts`) next to the code that it describes. Then declare in your tests which claims each test satisfies. The [Guide](guide.md) explains both steps with an example.

## 6. Run the tests in CI (optional)

Run your tests with the goldn reporters in every CI job. When all jobs finish, run `goldn evidence` on the results files. See [CI](ci.md) for the details and a GitHub Actions example.

This step is optional. You can also run your tests and `goldn evidence` on your own machine.

## 7. Install the skill (optional)

The goldn skill teaches your agent to write claims and tests for goldn:

```sh
npx skills add pwlmc/goldn
```
