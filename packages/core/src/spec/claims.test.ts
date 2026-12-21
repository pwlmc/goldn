import { isClaimId } from "./validate.ts";
import { describe, expect, it } from "vitest";
import { claim, claimSites, deriveClaimId, registeredClaims } from "./claims.ts";

describe("claim", () => {
  it("records the file that called claim(), innermost first, outside the claim itself", () => {
    const c = claim("sited", { id: "reg.sited" });
    expect(claimSites(c)[0]).toMatch(/claims\.test\.ts$/);
    expect(c).toEqual({ id: "reg.sited", description: "sited" });
    expect(claimSites({ id: "foreign", description: "d" })).toEqual([]);
  });
  it("returns the same object that is registered", () => {
    const c = claim("d", { id: "reg.same" });
    expect(c).toEqual({ id: "reg.same", description: "d" });
    expect(registeredClaims().filter((r) => r.id === "reg.same")[0]).toBe(c);
  });
  it("keeps duplicates in order", () => {
    const first = claim("1", { id: "reg.dup" });
    const second = claim("2", { id: "reg.dup" });
    const mine = registeredClaims().filter((r) => r.id === "reg.dup");
    expect(mine).toHaveLength(2);
    expect(mine[0]).toBe(first);
    expect(mine[1]).toBe(second);
  });
  it("never throws on invalid ids", () => {
    const c = claim("", { id: "Bad Id" });
    expect(c.id).toBe("Bad Id");
    expect(registeredClaims()).toContain(c);
  });
  it("derives the id from the description when none is given", () => {
    const c = claim("Derived claim works");
    expect(c.id).toBe("derived-claim-works");
    expect(c.description).toBe("Derived claim works");
  });
  it("prefers an explicit id", () => {
    expect(claim("Whatever", { id: "x.explicit" }).id).toBe("x.explicit");
  });
});

describe("deriveClaimId", () => {
  it("lowercases and slugs punctuation", () => {
    expect(deriveClaimId("A declined payment marks the order as failed.")).toBe(
      "a-declined-payment-marks-the-order-as-failed",
    );
  });
  it("strips accents", () => {
    expect(deriveClaimId("Café")).toBe("cafe");
  });
  it("prefixes claim- when not starting with a letter", () => {
    expect(deriveClaimId("3 retries")).toBe("claim-3-retries");
  });
  it("truncates to 80 chars without trailing dash", () => {
    const id = deriveClaimId(`${"a".repeat(79)} bbb`);
    expect(id).toBe("a".repeat(79));
    expect(deriveClaimId("word ".repeat(40)).length).toBeLessThanOrEqual(80);
    expect(deriveClaimId("word ".repeat(40)).endsWith("-")).toBe(false);
  });
  it("always yields a valid id and is deterministic", () => {
    for (const d of ["x", "9", "Hello, World!", "  spaced   out  ", "ÜBER 42", "a".repeat(200)]) {
      expect(isClaimId(deriveClaimId(d))).toBe(true);
      expect(deriveClaimId(d)).toBe(deriveClaimId(d));
    }
  });
});
