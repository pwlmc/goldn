import { describe, expect, it } from "vitest";
import { buildReport } from "./report.ts";
import { claim, decl, res } from "./fixtures.ts";

describe("buildReport", () => {
  const claims = [claim("a"), claim("b"), claim("c"), claim("d")];
  const declarations = [decl("a", "t1"), decl("b", "t1"), decl("c", "t2")];
  const results = [res("t1", "passed"), res("t2", "failed")];
  const diagnostics = [{ severity: "warning" as const, code: "load-failure" as const, message: "m" }];
  const r = buildReport({ claims, declarations, results, diagnostics });

  it("shared test gives each claim its own status; order kept", () => {
    expect(r.claims.map((c) => [c.claim.id, c.status])).toEqual([
      ["a", "passed"],
      ["b", "passed"],
      ["c", "failed"],
      ["d", "uncovered"],
    ]);
  });
  it("summary has all five keys", () => {
    expect(r.summary).toEqual({ uncovered: 1, declared: 0, passed: 2, failed: 1, inconclusive: 0 });
    expect(r.schemaVersion).toBe(1);
    expect(r.diagnostics).toBe(diagnostics);
  });
  it("attaches the claims file of each claim it knows, and leaves the others without one", () => {
    const withFiles = buildReport({
      claims,
      declarations,
      results,
      diagnostics,
      claimFiles: new Map([
        ["a", "src/x.claim.ts"],
        ["c", "src/y.claim.ts"],
      ]),
    });
    expect(withFiles.claims.map((c) => c.file)).toEqual(["src/x.claim.ts", undefined, "src/y.claim.ts", undefined]);
    expect("file" in (withFiles.claims[1] ?? {})).toBe(false);
    expect(r.claims.every((c) => !("file" in c))).toBe(true);
  });
  it("empty input", () => {
    const e = buildReport({ claims: [], declarations: [], results: [], diagnostics: [] });
    expect(Object.keys(e.summary).sort()).toEqual(["declared", "failed", "inconclusive", "passed", "uncovered"]);
  });
});
