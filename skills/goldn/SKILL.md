---
name: goldn
description: Oracle-driven development with TypeScript claims. Maintain a `<name>.claim.ts` file next to a source file; it states what must be true. Tests link to claims with `satisfies()`, and `goldn evidence` analyzes the evidence from your test runs. Use to derive claims from existing code + tests, or to write claims first and then generate tests + implementation. Triggers on "goldn", "claims file", "*.claim.ts", "write the claims for", "generate tests from claims", "satisfies".
---

# goldn: oracle-driven development

Claims (`*.claim.ts`) are the source of truth, written for humans to audit.
Tests and code are generated artifacts that must answer to them.

```
Claims ──(satisfies)──> Tests ──(project CI runs)──> Results files ──(goldn evidence)──> Claim status
```

A test declaring a claim is NOT proof the claim holds. A `passed` claim means its tests passed: evidence, not proof.

## Packages

- `@goldn/core`: `describe` (with `should`, `when`, `claim`), `claim`.
- `@goldn/vitest`: `satisfies`.
- `@goldn/vitest/reporter`: Vitest reporter writing results files (`goldn-results/vitest-<pid>.json` by default; option `outputFile`).
- `goldn` CLI (never runs tests): `goldn coverage` (static: claims vs declarations) and `goldn evidence [paths...]` (analyze results files, default `goldn-results`); both take `[--claim <id>]... [--verbose] [--cwd <dir>]`. Both group claims by the claims file that defines them (one line per file, like Vitest) and expand only the claims that need attention; `--verbose` expands every claim with its tests.

Workflow: configure the reporter (`reporters: ['default', '@goldn/vitest/reporter']`), run the project's tests, then `goldn evidence`. Use `goldn coverage` for a static-only audit.

## Setup

When the user asks you to configure a project for goldn:

1. Install `@goldn/cli` and `@goldn/core` as dev dependencies, and the adapter for the project's test runner (`@goldn/vitest` for Vitest). Use the project's package manager.
2. Add the reporter to the test config and keep the reporters that exist: `reporters: ["default", "@goldn/vitest/reporter"]`.
3. Add `goldn-results/` to `.gitignore`.
4. Run `goldn coverage` to check that the command works. Do not write claims yet. Ask the user which code to start with.

## File convention

For `magic.ts` with `magic.test.ts` (or `.spec.ts`), the claims live in `magic.claim.ts`, same directory, same basename.

## Claims file format

```ts
import { describe } from "@goldn/core";

const clamp = describe("clamp");

export const clampClaims = {
  belowMin: clamp.should("return `min`").when("the value is below `min`"),
  invalidRange: clamp.should("throw `RangeError`").when("`min` is greater than `max`"),
};
```

`describe(subject, { id? })` opens a scope, and `scope.describe(…)` opens a scope in a scope, to any depth. `scope.should(expected)` declares a claim. `.when(condition)` on it returns a new claim with the condition added. Repeated `.when()` calls merge their conditions with " and ".

- Description: `<scope descriptions joined with spaces> should <expected>`, then ` when <c1> and <c2>` with conditions. The claim `belowMin` reads: clamp should return `min` when the value is below `min`.
- Id: the scope id plus a slug of `<expected> when <c1> and <c2>`. The subject is the prefix, so it is not in the slug. The claim `belowMin` has the id `clamp.return-min-when-the-value-is-below-min`. `should` takes no `id`.
- Only the LAST node of a chain is a claim. A claim that you extend with `.when()` is not a claim. A shared base that you extend into two claims gives two claims. Do not export such a base, because a test that refers to it gets "not a known claim handle".
- Claims are plain data `{ id, description }`.

For an invariant, or for a claim whose id must not change with its wording, use free text. `scope.claim(description, { id? })` declares a claim in a scope, and its description has no subject added. For a claim that is not in a scope, use `claim(description, { id? })`:

```ts
import { claim } from "@goldn/core";

export const nonNegative = claim("clamp never returns a negative value for a non-negative range.", {
  id: "magic.clamp.non-negative",
});
```

Rules:
- Description: one observable behavior, falsifiable by a test. Behavior, not implementation. No claims about private helpers or call order unless observable.
- Claim id: a scope adds one segment (`deriveClaimId(description)`, or its `id`) to the ids of its claims, and a nested scope adds another. A claim adds its last segment the same way (for `should`, a slug of `<expected> when <conditions>`). In a scope, `id` is one segment after the scope prefix. For `claim()`, `id` is the whole id and defaults to `deriveClaimId(description)` (lowercase words joined by `-`, max 80 chars). Rewording a description that goes into an id changes the id. `should` takes no `id`, so a `should` claim changes its id with its wording. Declare a claim with `scope.claim(description, { id })` when CI, `--claim` or history refers to it, or when it is likely to be reworded. Ids are the link; changing one breaks traceability. Ids follow the id format: dot-separated lowercase kebab-case segments (`^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.…)*$`). A standalone explicit id starts with the file or feature name.
- Claims register when the file is loaded; `export` a claim, or a plain object that holds claims, to use it as a handle in tests (`it(satisfies(clampClaims.belowMin), fn)`). String ids are not accepted by `satisfies`. Keep it short enough to read in one sitting.
- Tests must import claim handles from a relative claims module: by name (`import { x } from "./m.claim.ts"`), the default export (`import x from "./m.claim.ts"`, for `export default claim(…)` or `export default { … }`), or as members of a namespace import (`import * as m from "./m.claim.ts"`, then `m.x`). For an exported object of claims, reference a member (`clampClaims.belowMin`, `clampClaims["below-min"]` for a name that is not an identifier, also `m.clampClaims.belowMin`); a bracket name must be a string literal, and destructuring the object is a local declaration and is rejected. Import from a `*.claim.ts` module (a re-export from one resolves; an `index.ts` barrel is not loaded, so it fails as an unknown handle). Local or shadowed references are rejected by static discovery.

## Linking tests

```ts
import { describe, expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { clampClaims } from "./magic.claim.ts";

describe("clamp", () => {
  it(satisfies(clampClaims.belowMin), () => {
    expect(clamp(-5, 0, 10)).toBe(0);
  });

  it(satisfies(clampClaims.invalidRange, "throws on an invalid range"), () => {
    expect(() => clamp(1, 10, 0)).toThrow(RangeError);
  });
});
```

`satisfies(claims, title?)` returns the test title. Put it as the first argument of `it(...)` or `test(...)` (also `.only`, `.skip`, `.todo`). It does not wrap the test function.

Rules:
- One test may satisfy several claims (`it(satisfies([a, b]), fn)`); one claim may have several tests.
- Generated title: for one claim it is the description as written. For an array, the descriptions are joined with " and ", and each one after the first starts with a lowercase letter (a first word with another capital letter, such as `API`, keeps its case).
- For two or more builder claims, give an explicit title, because the generated title repeats the subject: `satisfies([a, b], "Clamp handles both cases")`.
- The optional second argument is a string literal. It is the title, and nothing is generated.
- goldn refuses a generated title when ANOTHER claim has the same description. Give `satisfies()` an explicit title.
- `describe` titles must be string literals.
- Tests of one file need distinct full titles (`describe title > test title`): tests sharing one (a plain test counts too) get a `duplicate-test-title` error and count as no evidence. Use the explicit title.
- `satisfies()` anywhere except as the first argument of `it(...)`/`test(...)` is an error: `describe(...)`, `.each`, `.for` and the removed wrapper form `satisfies(claim, fn)`. `it.each`, `test.each`, `it.for` and `test.for` are not supported yet.
- goldn reads the test file with the TypeScript compiler (no test runs) and matches each result to its declaration by the full title and the file.
- Use the project's existing test framework and style; change only the title argument.
- A test with no `satisfies` is an orphan (reported by you, not by goldn).

## Mode A: code + tests exist, write the claims

1. Read the source file and its test file; list exported units.
2. Draft claims from what the code *intends* (names, docs, types, tests), not merely what it happens to do. Reuse existing test titles as descriptions.
3. Write `<name>.claim.ts`.
4. Replace the title of each existing test with `satisfies(...)`; if you must keep the old title, pass it as the second argument. Do not change test logic, structure, or move tests between `describe` blocks.
5. Run the project's tests (reporter configured), then `goldn evidence --cwd <root>`; or `goldn coverage --cwd <root>` for a static-only audit. Report explicitly:
   - **Unevidenced claims**: `uncovered` or `declared`.
   - **Orphan tests**: tests with no `satisfies`.
   - **Suspicious behavior**: code that looks like a bug; do not canonize it without asking.
6. Do not edit the source file.

## Mode B: claims first, then tests and code

1. If the claims file does not exist, interview the user briefly and draft it. Get approval before proceeding.
2. Generate tests from the claims: one test per claim, titled with `satisfies`.
3. Run the tests, then `goldn evidence`; tests must fail for the right reason (missing behavior, not syntax/import errors).
4. Implement the source until tests pass. Do not edit the claims or weaken tests to get green.
5. If implementation shows a claim is wrong or ambiguous, stop and ask the user to amend the claims.

## Audit check

Run the project's tests, then `goldn evidence`, before finishing and report the statuses. Without a test run, `goldn coverage` gives the static view (`covered` / `uncovered` only).

Statuses: `uncovered` (no test), `declared` (tests exist, no execution result reported), `passed` (all declared tests reported and passed: evidence, not proof), `failed` (matched evidence failed), `inconclusive` (a result exists but is unusable: skipped, or runtime claim ids disagree with the declaration, even if the runner reported failure). Details: [Statuses](../../packages/core/README.md#statuses).

**Mode A**: gaps are findings, not failures. Tests must pass as before; if they did not, say so.

**Mode B**: gaps are failures; fix them before finishing. No `uncovered`, `declared`, `failed` or `inconclusive` claims.

If claims and tests disagree, the claims win, unless the user says otherwise.
