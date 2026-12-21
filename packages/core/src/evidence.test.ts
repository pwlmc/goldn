import { describe, expect, it } from "vitest";
import { collectEvidence } from "./evidence.ts";
import { decl, res } from "./fixtures.ts";

describe("collectEvidence", () => {
  it("one test declaring two claims yields evidence for both", () => {
    const e = collectEvidence([decl("c1", "t"), decl("c2", "t")], [res("t", "passed")]);
    expect(e.map((x) => [x.claimId, x.status, x.provider])).toEqual([
      ["c1", "passed", "vitest"],
      ["c2", "passed", "vitest"],
    ]);
  });
  it("maps states and skips tests without result", () => {
    const e = collectEvidence(
      [decl("c", "a"), decl("c", "b"), decl("c", "c")],
      [res("a", "failed"), res("b", "skipped")],
    );
    expect(e.map((x) => x.status)).toEqual(["failed", "inconclusive"]);
  });
  it("runtime claim ids missing the declared claim -> inconclusive with note", () => {
    const e = collectEvidence([decl("c", "t")], [{ ...res("t", "passed"), claimIds: ["other"] }]);
    expect(e).toHaveLength(1);
    expect(e[0]?.status).toBe("inconclusive");
    expect(e[0]?.note).toContain("other");
    expect(e[0]?.note).toContain("c");
  });
  it("matching or undefined claimIds behave normally", () => {
    const m = collectEvidence([decl("c", "t")], [{ ...res("t", "passed"), claimIds: ["c"] }]);
    const u = collectEvidence([decl("c", "t")], [res("t", "passed")]);
    for (const e of [m, u]) {
      expect(e[0]?.status).toBe("passed");
      expect(e[0]?.note).toBeUndefined();
    }
  });
  it("test receiving only claim A at runtime: A normal, B inconclusive", () => {
    const e = collectEvidence([decl("A", "t"), decl("B", "t")], [{ ...res("t", "passed"), claimIds: ["A"] }]);
    expect(e.map((x) => [x.claimId, x.status])).toEqual([
      ["A", "passed"],
      ["B", "inconclusive"],
    ]);
  });
  it("carries the duration the test took in its own run", () => {
    const e = collectEvidence([decl("c", "t")], [{ ...res("t", "passed"), durationMs: 42 }]);
    expect(e[0]?.durationMs).toBe(42);
  });
});
