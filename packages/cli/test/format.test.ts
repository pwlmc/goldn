import { describe, expect, it } from "vitest";
import type { ClaimReport, ClaimStatus, Diagnostic, Report } from "@goldn/core";
import { formatCoverage, formatHuman } from "../src/format.ts";

const cr = (id: string, status: ClaimStatus, file: string | undefined, ms = 4): ClaimReport => {
  const testId = `t::${id}`;
  return {
    claim: { id, description: `desc of ${id}` },
    ...(file === undefined ? {} : { file }),
    status,
    declarations:
      status === "uncovered" ? [] : [{ claimId: id, testId, framework: "vitest", file: "t.ts", name: `test ${id}` }],
    evidence:
      status === "passed" || status === "failed" || status === "inconclusive"
        ? [{ claimId: id, testId, provider: "vitest", status, durationMs: ms }]
        : [],
    notRun: status === "declared" ? [testId] : [],
    reasons: status === "passed" ? [] : [`reason for ${id}`],
  };
};

const reportOf = (claims: readonly ClaimReport[], diagnostics: readonly Diagnostic[] = []): Report => ({
  schemaVersion: 1,
  claims,
  diagnostics,
  summary: {
    uncovered: claims.filter((c) => c.status === "uncovered").length,
    declared: claims.filter((c) => c.status === "declared").length,
    passed: claims.filter((c) => c.status === "passed").length,
    failed: claims.filter((c) => c.status === "failed").length,
    inconclusive: claims.filter((c) => c.status === "inconclusive").length,
  },
});

const kaput: Diagnostic = { severity: "error", code: "adapter-failure", message: "kaput" };

const startedAt = new Date(2026, 11, 21, 15, 26, 30).getTime(); // local time, so the clock reads the same in any zone

describe("formatHuman", () => {
  const report = reportOf([
    cr("c.passed", "passed", "a.claim.ts", 4),
    cr("c.failed", "failed", "a.claim.ts", 6),
    cr("c.ok", "passed", "b.claim.ts", 5),
    cr("c.none", "uncovered", "c.claim.ts"),
    cr("c.declared", "declared", "c.claim.ts"),
  ]);

  it("prints one line per claims file and expands only the claims that need attention", () => {
    expect(formatHuman(report).split("\n")).toEqual([
      "goldn evidence",
      "",
      "  ✘ a.claim.ts (2 claims) 10ms",
      "    ✘ failed desc of c.failed (c.failed)",
      "       · reason for c.failed",
      "     └─ (vitest) ✘ test c.failed [failed] t.ts",
      "  ✔ b.claim.ts (1 claim) 5ms",
      "  ○ c.claim.ts (2 claims)",
      "    ○ uncovered desc of c.none (c.none)",
      "       · reason for c.none",
      "    ◌ declared desc of c.declared (c.declared)",
      "       · reason for c.declared",
      "     └─ (vitest) ◌ test c.declared [not run] t.ts",
      "",
      " Claim Files  1 failed | 1 uncovered | 1 passed (3)",
      "      Claims  1 failed | 1 uncovered | 1 declared | 2 passed (5)",
    ]);
  });

  it("lists every claim with its tests under --verbose, with no blank lines between files or claims", () => {
    const lines = formatHuman(report, { verbose: true }).split("\n");
    expect(lines.slice(0, 11)).toEqual([
      "goldn evidence",
      "",
      "  ✘ a.claim.ts (2 claims) 10ms",
      "    ✔ passed desc of c.passed (c.passed)",
      "     └─ (vitest) ✔ test c.passed [passed] t.ts",
      "    ✘ failed desc of c.failed (c.failed)",
      "       · reason for c.failed",
      "     └─ (vitest) ✘ test c.failed [failed] t.ts",
      "  ✔ b.claim.ts (1 claim) 5ms",
      "    ✔ passed desc of c.ok (c.ok)",
      "     └─ (vitest) ✔ test c.ok [passed] t.ts",
    ]);
    // only the gap under the title and the one above the summary
    expect(lines.filter((l) => l === "")).toHaveLength(2);
  });

  it("uses a branch for every test but the last", () => {
    const two: ClaimReport = {
      ...cr("c.two", "passed", "a.claim.ts"),
      declarations: ["a", "b"].map((n) => ({ claimId: "c.two", testId: `t::${n}`, framework: "vitest", file: "t.ts", name: n })),
      evidence: ["a", "b"].map((n) => ({ claimId: "c.two", testId: `t::${n}`, provider: "vitest", status: "passed" as const, durationMs: 1 })),
    };
    const out = formatHuman(reportOf([two]), { verbose: true });
    expect(out).toContain("     ├─ (vitest) ✔ a [passed] t.ts");
    expect(out).toContain("     └─ (vitest) ✔ b [passed] t.ts");
  });

  it("takes the file's icon from its worst claim", () => {
    const icon = (statuses: readonly ClaimStatus[]) =>
      formatHuman(reportOf(statuses.map((s, i) => cr(`c.${i}`, s, "a.claim.ts")))).split("\n")[2];
    expect(icon(["passed", "inconclusive", "failed"])).toMatch(/^ {2}✘ a\.claim\.ts/);
    expect(icon(["passed", "uncovered", "declared"])).toMatch(/^ {2}○ a\.claim\.ts/);
    expect(icon(["passed", "declared"])).toMatch(/^ {2}◌ a\.claim\.ts/);
    expect(icon(["passed", "passed"])).toMatch(/^ {2}✔ a\.claim\.ts/);
  });

  it("counts a test once in the file time even when it backs several of the file's claims", () => {
    const shared = (id: string): ClaimReport => ({
      ...cr(id, "passed", "a.claim.ts"),
      declarations: [{ claimId: id, testId: "t::shared", framework: "vitest", file: "t.ts", name: "shared" }],
      evidence: [{ claimId: id, testId: "t::shared", provider: "vitest", status: "passed", durationMs: 7 }],
    });
    expect(formatHuman(reportOf([shared("c.x"), shared("c.y")]))).toContain("a.claim.ts (2 claims) 7ms");
  });

  it("shows no time for a file whose tests did not run", () => {
    expect(formatHuman(reportOf([cr("c.d", "declared", "a.claim.ts")]))).toContain("◌ a.claim.ts (1 claim)\n");
  });

  it("groups claims without a known file together instead of dropping them", () => {
    const out = formatHuman(reportOf([cr("c.x", "passed", undefined), cr("c.y", "passed", undefined)]));
    expect(out).toContain("(unknown file) (2 claims)");
  });

  it("ends with a vitest-style summary, after the diagnostics", () => {
    const lines = formatHuman(reportOf([cr("c.p", "passed", "a.claim.ts")], [kaput]), { startedAt, durationMs: 554 }).split("\n");
    expect(lines.slice(-4)).toEqual([
      " Claim Files  1 passed (1)",
      "      Claims  1 passed (1)",
      "    Start at  15:26:30",
      "    Duration  554ms",
    ]);
    expect(lines).toContain("  error adapter-failure: kaput");
    expect(lines.indexOf("Diagnostics (1)")).toBeLessThan(lines.indexOf(" Claim Files  1 passed (1)"));
  });

  it("omits Start at and Duration unless it is given them, and prints seconds once past 1s", () => {
    expect(formatHuman(reportOf([cr("c.p", "passed", "a.claim.ts")]))).not.toMatch(/Start at|Duration/);
    expect(formatHuman(reportOf([]), { durationMs: 1234 })).toContain("Duration  1.23s");
  });

  it("prints a summary for an empty report", () => {
    expect(formatHuman(reportOf([])).split("\n")).toEqual([
      "goldn evidence",
      "",
      " Claim Files  0 passed (0)",
      "      Claims  0 passed (0)",
    ]);
  });

  it("emits ANSI colors only when asked", () => {
    expect(formatHuman(report)).not.toContain("\u001b[");
    const colored = formatHuman(report, { color: true, verbose: true });
    expect(colored).toContain("\u001b[31;1m✘ failed");
    expect(colored).toContain("\u001b[31;1m✘\u001b[0m a.claim.ts");
    expect(colored).toContain("\u001b[31;1m1 failed\u001b[0m");
  });
});

describe("formatCoverage", () => {
  const two: ClaimReport = {
    ...cr("c.two", "declared", "a.claim.ts"),
    declarations: ["a", "b"].map((n) => ({ claimId: "c.two", testId: `t::${n}`, framework: "vitest", file: "t.ts", name: n })),
  };
  const report = reportOf([
    cr("c.one", "declared", "a.claim.ts"),
    two,
    cr("c.none", "uncovered", "b.claim.ts"),
    cr("c.three", "declared", "b.claim.ts"),
  ]);

  it("prints one line per claims file and expands only the uncovered claims", () => {
    expect(formatCoverage(report).split("\n")).toEqual([
      "goldn coverage (static analysis: no tests were run)",
      "",
      "  ✔ a.claim.ts (2 claims)",
      "  ○ b.claim.ts (2 claims)",
      "    ○ uncovered desc of c.none (c.none)",
      "",
      " Claim Files  1 uncovered | 1 covered (2)",
      "      Claims  1 uncovered | 3 covered (4)",
    ]);
  });

  it("lists every claim with its tests as a plain tree under --verbose", () => {
    expect(formatCoverage(report, { verbose: true }).split("\n").slice(0, 12)).toEqual([
      "goldn coverage (static analysis: no tests were run)",
      "",
      "  ✔ a.claim.ts (2 claims)",
      "    ✔ covered desc of c.one (c.one)",
      "     └─ (vitest) test c.one t.ts",
      "    ✔ covered desc of c.two (c.two)",
      "     ├─ (vitest) a t.ts",
      "     └─ (vitest) b t.ts",
      "  ○ b.claim.ts (2 claims)",
      "    ○ uncovered desc of c.none (c.none)",
      "    ✔ covered desc of c.three (c.three)",
      "     └─ (vitest) test c.three t.ts",
    ]);
  });

  it("never shows reasons, test states, times or the statuses a static run cannot report", () => {
    const withEvidence = reportOf([cr("c.p", "passed", "a.claim.ts"), cr("c.f", "failed", "a.claim.ts")]);
    const out = formatCoverage(withEvidence, { verbose: true, startedAt, durationMs: 9 });
    expect(out).not.toMatch(/reason for|\[|not run|declared|passed|failed|inconclusive/);
    expect(out).toContain("a.claim.ts (2 claims)\n");
    expect(out).toContain("Duration  9ms");
  });

  it("summarizes covered and uncovered files and claims after the diagnostics", () => {
    const out = formatCoverage(reportOf([cr("c.one", "declared", "a.claim.ts")], [kaput]));
    expect(out).toContain("error adapter-failure: kaput");
    expect(out.split("\n").slice(-2)).toEqual([" Claim Files  1 covered (1)", "      Claims  1 covered (1)"]);
    expect(out.indexOf("Diagnostics")).toBeLessThan(out.indexOf("Claim Files"));
  });

  it("colors covered green and uncovered red, only when asked", () => {
    expect(formatCoverage(report, { verbose: true })).not.toContain("\u001b[");
    const colored = formatCoverage(report, { color: true, verbose: true });
    expect(colored).toContain("\u001b[32m✔ covered");
    expect(colored).toContain("\u001b[31m○ uncovered");
    expect(colored).toContain("\u001b[31m○\u001b[0m b.claim.ts");
  });
});
