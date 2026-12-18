---
name: goldn
description: Oracle-driven development. Maintain a `<name>.claim.md` file next to a source file; it states what must be true and what evidence establishes it. Use to derive a claim markdown file from existing code + tests, or to write it first and then generate tests + implementation. Triggers on "goldn", "claim markdown file", "*.claim.md", "write the claims for", "generate tests from claims".
---

# goldn: oracle-driven development

The claim markdown file (`*.claim.md`) is the source of truth, written for humans to audit.
Tests and code are generated artifacts that must answer to it.

```
Claims ──(evidence)──> Tests ──(coverage)──> Code
```

Scope for now: **unit level, one source file**.

## File convention

For `magic.ts` with `magic.test.ts` (or `.spec.ts`), the claim markdown file is `magic.claim.md`, in the same directory, same basename.

## Claim markdown file format

```md
# magic.ts

<one or two lines: what this unit is for>

## Claims

- [C1] It returns 0 when the input list is empty.
- [C2] It throws `RangeError` when `n` is negative.
- [C3] It does not mutate its input.

## Out of scope

- Performance characteristics.
```

Rules:
- One claim = one observable behavior, phrased `It <does X> when <Y>`. Behavior, not implementation.
- Claims have stable ids `[C<n>]`. Never renumber; retire a claim by deleting it, never reuse its id.
- Each claim must be falsifiable by a unit test. If it cannot be, rewrite it or move it to Out of scope.
- No claims about private helpers, call order, or internals unless they are observable behavior.
- Keep it short. Humans must be able to read it in one sitting.

## Traceability

Every test names the claim it provides evidence for, in its title:

```ts
it("[C1] returns 0 when the input list is empty", ...)
```

Use the project's existing test framework and style. Several tests may cite one claim; a test cites at least one claim.

## Mode A: code + tests exist, write the claim markdown file

1. Read the source file and its test file.
2. Draft claims from what the code *intends* (names, docs, types, tests), not merely what it happens to do.
3. Write `<name>.claim.md`.
4. Add `[C<n>]` ids to existing test titles. Do not change test logic.
5. Report to the user, explicitly:
   - **Unevidenced claims**: claims with no test.
   - **Orphan tests**: tests matching no claim (propose a claim or flag as redundant).
   - **Suspicious behavior**: code behavior that looks like a bug; do not canonize it as a claim without asking.
6. Do not edit the source file.

## Mode B: claims first, then tests and code

1. If the claim markdown file does not exist, interview the user briefly and draft it. Get approval before proceeding.
2. Generate the test file from the claims: at least one test per claim, titled with its id.
3. Run the tests; they must fail for the right reason (missing behavior, not syntax/import errors).
4. Implement the source file until tests pass. Do not edit the claim markdown file or weaken tests to get green.
5. If implementation shows a claim is wrong or ambiguous, stop and ask the user to amend the claim markdown file.

## Audit check

Run before finishing, and report the result.

**Mode A** (describing existing work): gaps are findings, not failures.
- List unevidenced claims and orphan tests (already reported in step 5).
- Tests must still pass as before; if they did not pass before, say so.
- Every `[C<n>]` id cited in a test title must exist in the claim markdown file.

**Mode B** (generating work): gaps are failures; fix them before finishing.
- Every claim id appears in at least one test title.
- Every test cites an existing claim id.
- All tests pass.

If the claim markdown file and the tests disagree, the claim markdown file wins, unless the user says otherwise.
