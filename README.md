<p align="center">
    <a href="https://github.com/pwlmc/goldn" target="_blank" rel="noopener noreferrer">
      <img src="assets/goldn-logo-md.png" alt="goldn logo" width="180">
    </a>
</p>

<h1 align="center">goldn</h1>

<p align="center">
Oracle-Driven Development for the AI era.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> |
  <a href="docs/guide.md">Guide</a> |
  <a href="#adapters">Adapters</a> |
  <a href="#documentation">Documentation</a>
</p>

<p align="center">
<a href="https://www.npmjs.com/package/@goldn/cli"><img src="https://img.shields.io/npm/v/@goldn/cli?color=orange&label=npm" alt="current goldn version" /></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="license" /></a>
</p>

## Idea

Let agents write your code and tests, while keeping everything auditable by humans.

goldn is a specification system and evidence analyzer. A claims file (`*.claim.ts`) is the oracle: it states what must be true.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the claims (requirements, written in TypeScript close to the code).
- Agents generate tests and code. You commit both, but the claims are the source of truth.

goldn does not run tests: your CI runs them, possibly in many parallel processes or shards. A reporter in each process writes a results file, and goldn analyzes those files and reports how much evidence supports each claim.

## Quick start

> [!NOTE]
> The recommended setup uses the goldn skill and your own agent. To set up a project by hand, follow the steps in [Manual installation](docs/manual-installation.md).

Install the goldn skill for your agents with the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

Ask your agent to configure the project for goldn: `Use goldn to configure this project.`

After the agent configures the project, write your first claims. Ask your agent:

- For existing code with tests: `use goldn: reverse ODD, write the claims for src/magic.ts`.
- For new code: `use goldn: write the claims for X first, then tests, then implementation`.

The [Guide](docs/guide.md) explains claims, tests and reports in more detail.

## Adapters

An adapter connects a test framework to goldn. It finds which tests declare which claims, and a reporter writes the results of each test run to a results file. goldn does not run your tests, so the adapter is all that ties it to a framework.

- [Vitest](packages/vitest/README.md)

## Documentation

- [Guide](docs/guide.md): claims, tests and reports, step by step.
- [Manual installation](docs/manual-installation.md): set up a project without an agent.
- [CI](docs/ci.md): collect the results of parallel jobs and report them.

## License

See [LICENSE](LICENSE).
