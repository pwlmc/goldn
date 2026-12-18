# goldn

Oracle-driven development for the AI era.

Let agents write your code and tests, while keeping everything auditable by humans.

## Idea

A Markdown file is the **oracle**: it states what must be true and what evidence would establish it.

```
Oracle ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the oracle (requirements, as claims).
- Agents generate tests and code. Both are committed, but the oracle is the source of truth.
- Confidence in the code comes from tests; confidence in the tests comes from the oracle.

For a unit, `magic.ts` + `magic.test.ts` get a sibling `magic.oracle.md`: a list of "it should do X when Y" claims, each with an id that tests cite.

Status: early idea. Scope is unit level, single file.

## Install

Requires the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

## Use

- Existing code with tests: ask your agent "use goldn to write the oracle for `src/magic.ts`".
- New code: ask "use goldn: write the oracle for X first, then tests, then implementation".

See [`skills/goldn/SKILL.md`](skills/goldn/SKILL.md).

## License

See [LICENSE](LICENSE).
