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

## Scope

Scope for now: **one source file**, tested by one test file. A claim markdown file covers the whole file.

A **unit** is an exported symbol of that file (function, class, constant with behavior). One file may export several units; the claim markdown file has one section per unit, the way a test file has one `describe` per unit. Non-exported symbols are not units and get no claims.

Anything wider than one file (several modules together, integration, end to end) is out of scope for now. If asked, say so instead of stretching the format.

## File convention

For `magic.ts` with `magic.test.ts` (or `.spec.ts`), the claim markdown file is `magic.claim.md`, in the same directory, same basename.

## Claim markdown file format

```md
# magic.ts

<one or two lines: what this file is for>

## clamp

- It returns `min` when the value is below `min`.
- It returns `max` when the value is above `max`.
- It throws `RangeError` when `min` is greater than `max`.

## sum

- It returns 0 when the list is empty.
- It does not mutate its input.

## Out of scope

- Performance characteristics.
```

Rules:
- `#` title = the source file. Each `##` section = one exported unit, titled with the export's exact name. Order sections as the exports appear in the source.
- `## Out of scope` is reserved for the whole file; it is not a unit.
- Single-export file: still one `##` section, so adding an export later does not restructure the file.
- One claim = one observable behavior, one bullet, phrased `It <does X> when <Y>.`. Behavior, not implementation.
- Each claim must be falsifiable by a unit test. If it cannot be, rewrite it or move it to Out of scope.
- No claims about private helpers, call order, or internals unless they are observable behavior.
- A claim that spans several units belongs to the unit whose behavior it describes; if it truly needs two, it is beyond this scope.
- Keep it short. Humans must be able to read it in one sitting.

## Traceability

The link between a claim and a test is its **exact wording**. A claim `It returns 0 when the list is empty.` is evidenced by a test titled `returns 0 when the list is empty`, so the test reads "it returns 0 when the list is empty":

```ts
describe("sum", () => {
  it("returns 0 when the list is empty", ...)
})
```

Matching ignores the leading `It `, the trailing period, and the case of the first letter. Nothing else. Use the project's existing test framework and style.

The ideal is 1:1: one claim, one test, same words. When it is not 1:1, the wording link breaks, so say so with a comment in the test file, quoting the claim's exact text:

```ts
// claim: It returns `min` when the value is below `min`.
it("clamps low values", ...)           // title differs from the claim

// claim: It returns `max` when the value is above `max`.
// claim: It returns `min` when the value is below `min`.
it("clamps out-of-range values", ...)  // one test, several claims

// claim: It does not mutate its input.
it("leaves a frozen array intact", ...)
// claim: It does not mutate its input.
it("leaves the original array equal after the call", ...)   // several tests, one claim
```

Rules:
- One `// claim:` line per linked claim, always singular; never a combined `// claims:` block.
- Exact-wording match needs no comment. Any other link (title differs, many tests per claim, many claims per test) MUST have a `// claim:` comment.
- A test with neither a matching title nor a `// claim:` comment is an orphan.
- Do not paraphrase to "almost match". Either match exactly or comment.

Suite structure depends on the mode:
- **Generated tests (Mode B):** mirror the claim markdown file. One `describe` per unit section, named exactly like the section, with each test inside the `describe` of its claim's unit. Prefer 1:1.
- **Existing tests (Mode A):** preserve the suite as it is. Flat or differently grouped suites are fine. Never move tests between `describe` blocks, since that can change hook and setup scope.

## Mode A: code + tests exist, write the claim markdown file

1. Read the source file and its test file. List the exported units; each becomes a `##` section.
2. Draft claims from what the code *intends* (names, docs, types, tests), not merely what it happens to do. Where an existing test title already states an intended behavior, reuse its wording for the claim (`it("returns 0 when empty")` becomes `It returns 0 when empty.`) so the link needs no change to the test.
3. Write `<name>.claim.md`.
4. Where a claim and its test(s) are not an exact match, add `// claim:` comments to the tests. Comments only: do not change test logic, titles, or structure, and do not move tests.
5. Report to the user, explicitly:
   - **Unevidenced claims**: claims with no test.
   - **Orphan tests**: tests matching no claim (propose a claim or flag as redundant).
   - **Suspicious behavior**: code behavior that looks like a bug; do not canonize it as a claim without asking.
6. Do not edit the source file.

## Mode B: claims first, then tests and code

1. If the claim markdown file does not exist, interview the user briefly and draft it. Get approval before proceeding.
2. Generate the test file from the claims: one `describe` per unit section, one test per claim titled with its exact wording. Use `// claim:` comments only where a test genuinely must cover several claims or a claim needs several tests.
3. Run the tests; they must fail for the right reason (missing behavior, not syntax/import errors).
4. Implement the source file until tests pass. Do not edit the claim markdown file or weaken tests to get green.
5. If implementation shows a claim is wrong or ambiguous, stop and ask the user to amend the claim markdown file.

## Audit check

Run before finishing, and report the result.

**Mode A** (describing existing work): gaps are findings, not failures.
- List unevidenced claims and orphan tests (already reported in step 5).
- Tests must still pass as before; if they did not pass before, say so.
- Every `// claim:` comment must quote a claim that exists, exactly.
- Exports with no section are reported as unclaimed.

**Mode B** (generating work): gaps are failures; fix them before finishing.
- Every claim is linked to at least one test, by exact wording or `// claim:` comment.
- Every test is linked to at least one claim, inside the `describe` of that claim's unit.
- Every exported unit has a section, and every section names a real export.
- All tests pass.

If the claim markdown file and the tests disagree, the claim markdown file wins, unless the user says otherwise.
