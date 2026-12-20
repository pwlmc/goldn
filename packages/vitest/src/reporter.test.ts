import { describe, expect, it } from "vitest";
import { outputPathOf, testResultOf } from "./reporter.ts";
import type { CaseLike } from "./reporter.ts";

const mk = (
  state: string,
  extra: { errors?: { message?: string }[]; claims?: unknown; duration?: number } = {},
): CaseLike => ({
  fullName: "suite > case",
  module: { moduleId: "/proj/src/a/b.test.ts" },
  result: () => ({ state, ...(extra.errors ? { errors: extra.errors } : {}) }),
  diagnostic: () => (extra.duration === undefined ? undefined : { duration: extra.duration }),
  meta: () => (extra.claims === undefined ? {} : { goldn: { claims: extra.claims } }),
});
const of = testResultOf("/proj");

describe("testResultOf", () => {
  it("maps states, todo/pending to skipped", () => {
    expect(of(mk("passed")).state).toBe("passed");
    expect(of(mk("failed")).state).toBe("failed");
    expect(of(mk("skipped")).state).toBe("skipped");
    expect(of(mk("pending")).state).toBe("skipped");
  });
  it("builds posix root-relative testId and duration", () => {
    const r = of(mk("passed", { duration: 12 }));
    expect(r.testId).toBe("src/a/b.test.ts::suite > case");
    expect(r.durationMs).toBe(12);
    expect(of(mk("passed")).durationMs).toBe(0);
  });
  it("keeps first error message for failures only", () => {
    const errors = [{ message: "boom" }, { message: "later" }];
    expect(of(mk("failed", { errors })).error).toBe("boom");
    expect(of(mk("passed", { errors })).error).toBeUndefined();
  });
  it("includes claimIds only when present", () => {
    expect(of(mk("passed", { claims: ["a.b"] })).claimIds).toEqual(["a.b"]);
    expect("claimIds" in of(mk("passed"))).toBe(false);
  });
});

describe("outputPathOf", () => {
  it("defaults to goldn-results/vitest-<pid>.json", () => {
    expect(outputPathOf("/proj", 42)).toBe("/proj/goldn-results/vitest-42.json");
  });
  it("resolves option relative to root, keeps absolute", () => {
    expect(outputPathOf("/proj", 42, "out/r.json")).toBe("/proj/out/r.json");
    expect(outputPathOf("/proj", 42, "/x/r.json")).toBe("/x/r.json");
  });
});
