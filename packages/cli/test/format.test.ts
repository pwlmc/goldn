import { describe, expect, it } from "vitest";
import type { ClaimReport, ClaimStatus, Report } from "@goldn/core";
import { formatHuman } from "../src/format.ts";

const cr = (id: string, status: ClaimStatus): ClaimReport => ({
  claim: { id, description: `desc of ${id}` },
  status,
  declarations: status === "uncovered" ? [] : [{ claimId: id, testId: `t::${id}`, framework: "vitest", file: "t.ts", name: `test ${id}` }],
  evidence: status === "passed" ? [{ claimId: id, testId: `t::${id}`, provider: "vitest", status: "passed" }] : [],
  notRun: status === "declared" ? [`t::${id}`] : [],
  reasons: [`reason for ${id}`],
});

const statuses: readonly ClaimStatus[] = ["uncovered", "declared", "passed", "failed", "inconclusive"];
const report: Report = {
  schemaVersion: 1,
  claims: statuses.map((s) => cr(`c.${s}`, s)),
  diagnostics: [{ severity: "error", code: "adapter-failure", message: "kaput" }],
  summary: { uncovered: 1, declared: 1, passed: 1, failed: 1, inconclusive: 1 },
};

describe("formatHuman", () => {
  const out = formatHuman(report);
  const at = (s: string) => out.indexOf(s);

  it("lists claims flat in report order, not grouped by status", () => {
    const order = statuses.map((st) => at(`(c.${st})`));
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect(out).not.toMatch(/Missing evidence|Failed \(|Passed \(/);
  });

  it("shows header as `icon status description (id)` followed by reasons then tests", () => {
    const lines = out.split("\n");
    const i = lines.indexOf("  ✔ passed desc of c.passed (c.passed)");
    expect(i).toBeGreaterThan(-1);
    expect(lines[i + 1]).toBe("     · reason for c.passed");
    expect(lines[i + 2]).toBe("   └─ (vitest) ✔ test c.passed [passed] t.ts");
  });

  it("lists tests with result state, diagnostics and summary", () => {
    expect(out).toContain("· reason for c.failed");
    expect(out).toContain("└─ (vitest) ◌ test c.declared [not run] t.ts");
    expect(out).toContain("error adapter-failure: kaput");
    expect(out).toContain("Summary: 1 passed, 1 failed, 1 inconclusive, 1 declared, 1 uncovered");
  });

  it("uses a branch for every test but the last", () => {
    const two: ClaimReport = {
      ...cr("c.two", "passed"),
      declarations: ["a", "b"].map((n) => ({ claimId: "c.two", testId: `t::${n}`, framework: "vitest", file: "t.ts", name: n })),
      evidence: ["a", "b"].map((n) => ({ claimId: "c.two", testId: `t::${n}`, provider: "vitest", status: "passed" as const })),
    };
    const o = formatHuman({ ...report, claims: [two] });
    expect(o).toContain("├─ (vitest) ✔ a [passed] t.ts");
    expect(o).toContain("└─ (vitest) ✔ b [passed] t.ts");
  });

  it("emits ANSI colors only when asked", () => {
    expect(out).not.toContain("\u001b[");
    expect(formatHuman(report, { color: true })).toContain("\u001b[31;1m✘ failed");
  });
});
