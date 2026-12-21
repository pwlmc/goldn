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

- `goldn`: `claim`.
- `@goldn/vitest`: `satisfies`.
- `@goldn/vitest/reporter`: Vitest reporter writing results files (`goldn-results/vitest-<pid>.json` by default; option `outputFile`).
- `goldn` CLI (never runs tests): `goldn coverage` (static: claims vs declarations) and `goldn evidence [paths...]` (analyze results files, default `goldn-results`); both take `[--claim <id>]... [--verbose] [--cwd <dir>]`. Both group claims by the claims file that defines them (one line per file, like Vitest) and expand only the claims that need attention; `--verbose` expands every claim with its tests.

Workflow: configure the reporter (`reporters: ['default', '@goldn/vitest/reporter']`), run the project's tests, then `goldn evidence`. Use `goldn coverage` for a static-only audit.

## File convention

For `magic.ts` with `magic.test.ts` (or `.spec.ts`), the claims live in `magic.claim.ts`, same directory, same basename.

## Claims file format

```ts
import { claim } from "@goldn/core";

export const belowMin = claim("clamp returns `min` when the value is below `min`.", {
  id: "magic.clamp.below-min", // optional; derived from the description when omitted
});

export const invalidRange = claim("clamp throws `RangeError` when `min` is greater than `max`.");
```

A pack groups related claims under one name; each id is `<name>.<key kebab-cased>`, so it survives rewording:

```ts
export const clampClaims = claims("magic.clamp", {
  belowMin: "clamp returns `min` when the value is below `min`.", // id: magic.clamp.below-min
  invalidRange: "clamp throws `RangeError` when `min` is greater than `max`.",
});
```

Rules:
- `description` (first argument): one observable behavior, falsifiable by a test. Behavior, not implementation. No claims about private helpers or call order unless observable.
- Claim id: optional `id`; defaults to `deriveClaimId(description)` (lowercase words joined by `-`, max 80 chars). Rewording the description changes a derived id, so set an explicit `id` when the claim is referenced from CI, `--claim` or history, or likely to be reworded. Ids are the link; changing one breaks traceability. Explicit ids and derived slugs follow the id format: dot-separated lowercase kebab-case segments (`^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.…)*$`); explicit ids are prefixed by the file/feature.
- Claims register when the file is loaded; `export` a claim to use it as a handle in tests (`satisfies(belowMin, fn)`). String ids are not accepted by `satisfies`. Keep it short enough to read in one sitting.
- Tests must import claim handles from a relative claims module: by name (`import { x } from "./m.claim.ts"`), the default export (`import x from "./m.claim.ts"`, for `export default claim(…)` or `claims(…)`), or as members of a namespace import (`import * as m from "./m.claim.ts"`, then `m.x`). For a pack, reference a key (`clampClaims.belowMin`, `clampClaims["below-min"]` for a key that is not an identifier, also `m.clampClaims.belowMin`); a bracket key must be a string literal, and destructuring a pack is a local declaration and is rejected. Import from a `*.claim.ts` module (a re-export from one resolves; an `index.ts` barrel is not loaded, so it fails as an unknown handle). Local or shadowed references are rejected by static discovery.

## Linking tests

```ts
import { describe, expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { belowMin, invalidRange } from "./magic.claim.ts";

describe("clamp", () => {
  it(
    "returns min when below min",
    satisfies(belowMin, () => {
      expect(clamp(-5, 0, 10)).toBe(0);
    }),
  );

  it(
    "throws on an invalid range",
    satisfies(invalidRange, () => {
      expect(() => clamp(1, 10, 0)).toThrow(RangeError);
    }),
  );
});
```

Rules:
- One test may satisfy several claims (`satisfies([a, b], fn)`); one claim may have several tests.
- Test titles and `describe` titles must be string literals or `<handle>.description` of a claim handle imported from a claims file (`it(belowMin.description, satisfies(belowMin, fn))` keeps title and claim in sync); no `test.each` for declared tests.
- Tests of one file need distinct full titles: tests sharing one (a test without `satisfies` counts, and so do two claims with the same description used as titles) get a `duplicate-test-title` error and count as no evidence.
- Use the project's existing test framework and style; wrap only the body.
- A test with no `satisfies` is an orphan (reported by you, not by goldn).

## Mode A: code + tests exist, write the claims

1. Read the source file and its test file; list exported units.
2. Draft claims from what the code *intends* (names, docs, types, tests), not merely what it happens to do. Reuse existing test titles as descriptions.
3. Write `<name>.claim.ts`.
4. Wrap existing test bodies with `satisfies(...)`. Do not change test logic, titles, structure, or move tests between `describe` blocks.
5. Run the project's tests (reporter configured), then `goldn evidence --cwd <root>`; or `goldn coverage --cwd <root>` for a static-only audit. Report explicitly:
   - **Unevidenced claims**: `uncovered` or `declared`.
   - **Orphan tests**: tests with no `satisfies`.
   - **Suspicious behavior**: code that looks like a bug; do not canonize it without asking.
6. Do not edit the source file.

## Mode B: claims first, then tests and code

1. If the claims file does not exist, interview the user briefly and draft it. Get approval before proceeding.
2. Generate tests from the claims: one test per claim, wrapped in `satisfies`.
3. Run the tests, then `goldn evidence`; tests must fail for the right reason (missing behavior, not syntax/import errors).
4. Implement the source until tests pass. Do not edit the claims or weaken tests to get green.
5. If implementation shows a claim is wrong or ambiguous, stop and ask the user to amend the claims.

## Audit check

Run the project's tests, then `goldn evidence`, before finishing and report the statuses. Without a test run, `goldn coverage` gives the static view (`covered` / `uncovered` only).

Statuses: `uncovered` (no test), `declared` (tests exist, no execution result reported), `passed` (all declared tests reported and passed: evidence, not proof), `failed` (matched evidence failed), `inconclusive` (a result exists but is unusable: skipped, or runtime claim ids disagree with the declaration, even if the runner reported failure).

**Mode A**: gaps are findings, not failures. Tests must pass as before; if they did not, say so.

**Mode B**: gaps are failures; fix them before finishing. No `uncovered`, `declared`, `failed` or `inconclusive` claims.

If claims and tests disagree, the claims win, unless the user says otherwise.
