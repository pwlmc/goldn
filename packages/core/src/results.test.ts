import { describe, expect, it } from "vitest";
import { mergeResults, parseResults, serializeResults } from "./results.ts";
import { res } from "./fixtures.ts";

const parse = (o: unknown) => parseResults(JSON.stringify(o));
const file = (r: unknown) => ({ schemaVersion: 1, results: [r] });
const ok = { testId: "t", framework: "vitest", state: "passed", durationMs: 1 };

describe("results serialization", () => {
  it("round trips", () => {
    const rs = [{ ...res("a", "failed"), error: "boom", claimIds: ["c1"] }, res("b", "passed")];
    const p = parseResults(serializeResults(rs));
    expect(p.toResult()).toEqual({ ok: true, value: rs });
  });
  it.each([
    ["malformed JSON", "{nope"],
    ["wrong schemaVersion", JSON.stringify({ schemaVersion: 2, results: [] })],
    ["bad state", JSON.stringify(file({ ...ok, state: "weird" }))],
    ["negative duration", JSON.stringify(file({ ...ok, durationMs: -1 }))],
    ["bad claimIds", JSON.stringify(file({ ...ok, claimIds: [1] }))],
  ])("rejects %s", (_n, text) => {
    expect(parseResults(text).toResult().ok).toBe(false);
  });
  it("accepts valid entry", () => {
    expect(parse(file(ok)).toResult().ok).toBe(true);
  });
});

describe("mergeResults", () => {
  it("failed > passed > skipped", () => {
    expect(mergeResults([res("a", "skipped"), res("a", "passed")])[0]?.state).toBe("passed");
    expect(mergeResults([res("a", "passed"), res("a", "failed"), res("a", "passed")])[0]?.state).toBe("failed");
    expect(mergeResults([res("a", "skipped"), res("a", "skipped")])).toHaveLength(1);
  });
  it("retried failure then pass stays failed", () => {
    expect(mergeResults([res("a", "failed"), res("a", "passed")])[0]?.state).toBe("failed");
  });
  it("keeps first-seen order", () => {
    expect(mergeResults([res("b", "passed"), res("a", "passed"), res("b", "failed")]).map((r) => r.testId)).toEqual(["b", "a"]);
  });
  it("keeps claimIds of the chosen result", () => {
    const m = mergeResults([{ ...res("a", "passed"), claimIds: ["x"] }, { ...res("a", "failed"), claimIds: ["y"] }]);
    expect(m[0]?.claimIds).toEqual(["y"]);
  });
});
