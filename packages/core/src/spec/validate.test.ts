import { describe, expect, it } from "vitest";
import { isClaimId, validateClaim } from "./validate.ts";

const errors = (v: ReturnType<typeof validateClaim>) => v.match((e) => e, () => []);

describe("isClaimId", () => {
  it.each(["checkout.successful-payment", "a", "a1.b-2.c", "abc"])("accepts %s", (id) => {
    expect(isClaimId(id)).toBe(true);
  });
  it.each(["Checkout", "a..b", "a.-b", "1a", "", "a-", "a.b.", "a_b", "a b"])("rejects %j", (id) => {
    expect(isClaimId(id)).toBe(false);
  });
});

describe("validateClaim", () => {
  it("returns a clean claim dropping extras", () => {
    const r = validateClaim({ id: "a.b", description: "d", extra: 1 });
    expect(r.match(() => null, (c) => c)).toEqual({ id: "a.b", description: "d" });
  });
  it("accumulates multiple errors with claimId", () => {
    const e = errors(validateClaim({ id: "Bad", description: "  " }));
    expect(e.map((x) => x.code)).toEqual(["invalid-claim-id", "empty-description"]);
    expect(e.every((x) => x.claimId === "Bad")).toBe(true);
  });
  it("omits claimId when id is not a string", () => {
    const e = errors(validateClaim({ id: 3, description: "d" }));
    expect(e).toHaveLength(1);
    expect("claimId" in e[0]!).toBe(false);
  });
  it("rejects non-objects", () => {
    expect(errors(validateClaim(null))[0]!.code).toBe("invalid-shape");
    expect(errors(validateClaim([]))[0]!.code).toBe("invalid-shape");
  });
});
