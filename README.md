# goldn

Oracle-driven development for the AI era.

Let agents write your code and tests, while keeping everything auditable by humans.

## Idea

A **claim markdown file** (`*.claim.md`) is the **oracle**: it states what must be true and what evidence would establish it.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

- You own the claim markdown file (requirements, as claims).
- Agents generate tests and code. Both are committed, but the claim markdown file is the source of truth.
- Confidence in the code comes from tests; confidence in the tests comes from the claims.

For a unit, `magic.ts` + `magic.test.ts` get a sibling claim markdown file, `magic.claim.md`: a list of "it should do X when Y" claims, each with an id that tests cite.

## Install

Requires the [skills](https://github.com/vercel-labs/skills) CLI:

```sh
npx skills add pwlmc/goldn
```

## Use

- Existing code with tests: ask your agent "use goldn to write the claim markdown file for `src/magic.ts`".
- New code: ask "use goldn: write the claim markdown file for X first, then tests, then implementation".

See [`skills/goldn/SKILL.md`](skills/goldn/SKILL.md).

## License

See [LICENSE](LICENSE).
