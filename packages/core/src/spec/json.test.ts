import { describe, expect, it } from "vitest";
import { claimsFromJson, claimsToJson } from "./json.ts";
import { claim } from "./claims.ts";

describe("claims json", () => {
  const claims = [claim("one", { id: "a.one" }), claim("two", { id: "a.two" })];

  it("round-trips through JSON text", () => {
    const back = claimsFromJson(JSON.parse(JSON.stringify(claimsToJson(claims))));
    expect(back.match(() => null, (c) => c)).toEqual(claims);
  });
  it("rejects duplicate ids", () => {
    const e = claimsFromJson([...claimsToJson(claims) as unknown[], { id: "a.two", description: "x" }]).match((x) => x, () => []);
    expect(e.map((x) => x.code)).toEqual(["invalid-shape"]);
    expect(e[0]!.claimId).toBe("a.two");
  });
  it("rejects non-array input", () => {
    const e = claimsFromJson({}).match((x) => x, () => []);
    expect(e[0]!.code).toBe("invalid-shape");
  });
  it("accumulates errors across claims", () => {
    const e = claimsFromJson([{ id: "X" }, { id: "y", description: "" }]).match((x) => x, () => []);
    expect(e.length).toBeGreaterThan(2);
  });
});
