import { describe, expect, it } from "vitest";
import { evaluateClaim } from "./status.ts";
import { claim, decl, ev } from "./fixtures.ts";

const c = claim("c");

describe("evaluateClaim", () => {
  it("uncovered", () => {
    const r = evaluateClaim(c, [], []);
    expect(r.status).toBe("uncovered");
    expect(r.reasons.length).toBeGreaterThan(0);
  });
  it("declared lists tests", () => {
    const r = evaluateClaim(c, [decl("c", "t1")], []);
    expect(r.status).toBe("declared");
    expect(r.notRun).toEqual(["t1"]);
    expect(r.reasons.join()).toContain("t1");
  });
  it("passing tests give passed with no extra reasons", () => {
    const r = evaluateClaim(c, [decl("c", "t")], [ev("c", "t", "passed")]);
    expect(r.status).toBe("passed");
    expect(r.reasons).toEqual([]);
  });
  it("failed beats notRun", () => {
    const r = evaluateClaim(c, [decl("c", "a"), decl("c", "b")], [ev("c", "a", "failed")]);
    expect(r.status).toBe("failed");
    expect(r.notRun).toEqual(["b"]);
    expect(r.reasons.join()).toContain("a");
  });
  it("passed test plus a declared test not run -> inconclusive", () => {
    const r = evaluateClaim(c, [decl("c", "a"), decl("c", "b")], [ev("c", "a", "passed")]);
    expect(r.status).toBe("inconclusive");
    expect(r.reasons.join()).toContain("b");
  });
  it("skipped evidence -> inconclusive", () => {
    const r = evaluateClaim(c, [decl("c", "a")], [ev("c", "a", "inconclusive")]);
    expect(r.status).toBe("inconclusive");
    expect(r.reasons.join()).toMatch(/skipped tests: a/);
  });
  it("two passing tests -> passed", () => {
    const r = evaluateClaim(c, [decl("c", "a"), decl("c", "b")], [ev("c", "a", "passed"), ev("c", "b", "passed")]);
    expect(r.status).toBe("passed");
  });
  it("mismatched runtime claim ids make the claim inconclusive with the note", () => {
    const note = "runtime claim ids [x] do not include statically declared claim c";
    const r = evaluateClaim(c, [decl("c", "t")], [{ ...ev("c", "t", "inconclusive"), note }]);
    expect(r.status).toBe("inconclusive");
    expect(r.reasons).toContain(note);
    expect(r.reasons.join()).not.toMatch(/skipped tests/);
  });
});
