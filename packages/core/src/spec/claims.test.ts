import { isClaimId } from "./validate.ts";
import { describe, expect, it } from "vitest";
import { claim, claims, claimSites, deriveClaimId, handleKey, isClaimPack, registeredClaims, titleOfClaims } from "./claims.ts";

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

describe("claims", () => {
  it("registers one claim per key, with the id `<name>.<key kebab-cased>`", () => {
    const pack = claims("packs-a", { successfulPayment: "A payment succeeds", failedPayment: "A payment fails" });
    expect(pack.successfulPayment).toEqual({ id: "packs-a.successful-payment", description: "A payment succeeds" });
    expect(pack.failedPayment).toEqual({ id: "packs-a.failed-payment", description: "A payment fails" });
    const registered = registeredClaims();
    expect(registered).toContain(pack.successfulPayment);
    expect(registered).toContain(pack.failedPayment);
    expect(registered.filter((c) => c.id.startsWith("packs-a."))).toHaveLength(2);
  });

  it("does not change an id when the description is reworded", () => {
    const before = claims("packs-b", { refund: "A paid order can be refunded" });
    const after = claims("packs-b", { refund: "Refunds are possible for paid orders" });
    expect(after.refund.id).toBe(before.refund.id);
  });

  it.each([
    ["successfulPayment", "successful-payment"],
    ["HTTPServer", "http-server"],
    ["parseHTMLString", "parse-html-string"],
    ["already-kebab", "already-kebab"],
    ["snake_case_key", "snake-case-key"],
    ["retries2", "retries2"],
    ["a1B", "a1-b"],
  ])("kebab-cases the key %s to %s", (key, segment) => {
    expect(Object.values(claims("packs-k", { [key]: "d" }))[0]?.id).toBe(`packs-k.${segment}`);
  });

  it("yields valid ids for ordinary names and keys, and leaves invalid ones for validation to report", () => {
    expect(isClaimId(claims("cart", { emptyCart: "d" }).emptyCart.id)).toBe(true);
    expect(isClaimId(claims("cart", { "2fa": "d" })["2fa"].id)).toBe(false);
    expect(isClaimId(claims("Bad Name", { ok: "d" }).ok.id)).toBe(false);
  });

  it("records the calling file for every member, and marks the result as a pack", () => {
    const pack = claims("packs-s", { one: "1", two: "2" });
    expect(claimSites(pack.one)[0]).toMatch(/claims\.test\.ts$/);
    expect(claimSites(pack.two)).toEqual(claimSites(pack.one));
    expect(isClaimPack(pack)).toBe(true);
    expect(isClaimPack({ one: pack.one })).toBe(false);
    expect(isClaimPack(pack.one)).toBe(false);
    expect(isClaimPack(null)).toBe(false);
  });

  it("returns a frozen object", () => {
    expect(Object.isFrozen(claims("packs-f", { x: "d" }))).toBe(true);
  });
});

describe("handleKey", () => {
  it("is `<file>#<export>` for an exported claim", () => {
    expect(handleKey("src/x.claim.ts", "failedPayment")).toBe("src/x.claim.ts#failedPayment");
  });

  it("never lets a pack key alias an export, or one pack key another", () => {
    const keys = [
      handleKey("f", "a.b"),
      handleKey("f", "a", "b"),
      handleKey("f", "a", "b.c"),
      handleKey("f", "a.b", "c"),
      handleKey("f", "a", ""),
      handleKey("f", "a"),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("titleOfClaims", () => {
  const d = (description: string) => ({ description });

  it("is the description of a single claim, unchanged", () => {
    expect(titleOfClaims([d("A payment succeeds")])).toBe("A payment succeeds");
    expect(titleOfClaims([d("API calls are retried")])).toBe("API calls are retried");
  });
  it("joins with and, lowercasing the first letter of every description after the first", () => {
    expect(titleOfClaims([d("A payment succeeds"), d("An order is created"), d("The cart is emptied")])).toBe(
      "A payment succeeds and an order is created and the cart is emptied",
    );
  });
  it("keeps a first word that has another capital, so acronyms are not mangled", () => {
    expect(titleOfClaims([d("A payment succeeds"), d("API calls are retried"), d("HTTPServer starts")])).toBe(
      "A payment succeeds and API calls are retried and HTTPServer starts",
    );
  });
  it("leaves a description that does not start with a capital as it is", () => {
    expect(titleOfClaims([d("A payment succeeds"), d("3 retries happen"), d("iOS builds pass")])).toBe(
      "A payment succeeds and 3 retries happen and iOS builds pass",
    );
  });
  it("lowercases a single capital letter word", () => {
    expect(titleOfClaims([d("It works"), d("A is the default")])).toBe("It works and a is the default");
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
