import { isClaimId } from "./validate.ts";
import { describe, expect, expectTypeOf, it } from "vitest";
import { claim, claimSites, deriveClaimId, describe as scoped, handleKey, registeredClaims, titleOfClaims } from "./claims.ts";
import type { Claim } from "./types.ts";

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

describe("describe", () => {
  it("prefixes the id of a claim with the slug of the scope description", () => {
    const c = scoped("Some scope description").claim("Foo");
    expect(c).toEqual({ id: "some-scope-description.foo", description: "Foo" });
    expect(registeredClaims()).toContain(c);
  });

  it("adds one segment for every nesting level", () => {
    const inner = scoped("Outer scope").describe("Inner scope");
    expect(inner.claim("Deep claim").id).toBe("outer-scope.inner-scope.deep-claim");
    expect(inner.describe("Third").describe("Fourth").claim("Leaf").id).toBe("outer-scope.inner-scope.third.fourth.leaf");
  });

  it("keeps a scope reusable: claims and nested scopes share its prefix and do not leak into it", () => {
    const s = scoped("Reuse");
    const a = s.describe("A").claim("x");
    const b = s.describe("B").claim("x");
    const direct = s.claim("x");
    expect([a.id, b.id, direct.id]).toEqual(["reuse.a.x", "reuse.b.x", "reuse.x"]);
  });

  it("lets an explicit id pin one segment, so rewording a description does not change the id", () => {
    const before = scoped("Old wording", { id: "pinned" }).describe("Old inner", { id: "mid" }).claim("Old claim", { id: "leaf" });
    const after = scoped("New wording", { id: "pinned" }).describe("New inner", { id: "mid" }).claim("New claim", { id: "leaf" });
    expect(before.id).toBe("pinned.mid.leaf");
    expect(after.id).toBe("pinned.mid.leaf");
  });

  it("yields valid ids for ordinary descriptions, and leaves invalid ones for validation to report", () => {
    expect(isClaimId(scoped("Checkout").claim("An approved payment marks the order as paid").id)).toBe(true);
    expect(isClaimId(scoped("2fa login").claim("works").id)).toBe(true);
    expect(isClaimId(scoped("S").claim("c", { id: "2fa" }).id)).toBe(false);
    expect(isClaimId(scoped("S", { id: "Bad Segment" }).claim("c").id)).toBe(false);
  });

  it("records the calling file for a claim at every nesting level", () => {
    const s = scoped("Sited");
    expect(claimSites(s.claim("top"))[0]).toMatch(/claims\.test\.ts$/);
    expect(claimSites(s.describe("inner").claim("nested"))[0]).toMatch(/claims\.test\.ts$/);
  });

  it("returns a frozen scope", () => {
    expect(Object.isFrozen(scoped("Frozen"))).toBe(true);
  });

  it("types the description of a claim as a literal, so an editor hover shows it", () => {
    const c = scoped("Typed").claim("A declined payment marks the order as failed");
    expectTypeOf(c).toEqualTypeOf<Claim<"A declined payment marks the order as failed">>();
    expectTypeOf(claim("Standalone")).toEqualTypeOf<Claim<"Standalone">>();
    expectTypeOf(c).toExtend<Claim>();
    // @ts-expect-error
    expectTypeOf(c).toEqualTypeOf<Claim<"another description">>();
  });
});

describe("should/when", () => {
  it("builds the description from the scope, the expectation and the conditions, and the id from the scope prefix and the expectation", () => {
    const checkout = scoped("Checkout");
    const c = checkout.should("mark the order as paid").when("the payment is approved");
    expect(c.description).toBe("Checkout should mark the order as paid when the payment is approved");
    expect(c.id).toBe("checkout.mark-the-order-as-paid-when-the-payment-is-approved");
    expect(isClaimId(c.id)).toBe(true);
  });

  it("needs no condition", () => {
    const c = scoped("Checkout").should("format totals as dollars");
    expect(c).toEqual({ id: "checkout.format-totals-as-dollars", description: "Checkout should format totals as dollars" });
  });

  it("merges repeated when() conditions with 'and', in call order", () => {
    const c = scoped("Checkout").should("fail the order").when("a payment is declined").when("the card is expired");
    expect(c.description).toBe("Checkout should fail the order when a payment is declined and the card is expired");
    expect(c.id).toBe("checkout.fail-the-order-when-a-payment-is-declined-and-the-card-is-expired");
  });

  it("joins every nested scope description into the subject, and every id into the prefix", () => {
    const c = scoped("Checkout").describe("Payment").describe("Card").should("reject an expired card");
    expect(c.description).toBe("Checkout Payment Card should reject an expired card");
    expect(c.id).toBe("checkout.payment.card.reject-an-expired-card");
  });

  it("gives every claim that extends one base its own id", () => {
    const base = scoped("Pin").should("fail");
    const declined = base.when("a payment is declined");
    const expired = base.when("the card is expired");
    expect(declined.id).toBe("pin.fail-when-a-payment-is-declined");
    expect(expired.id).toBe("pin.fail-when-the-card-is-expired");
  });

  it("keeps only the last node of a chain registered", () => {
    const base = scoped("Sup").should("fail");
    const declined = base.when("declined");
    const expired = base.when("expired");
    const both = declined.when("expired");
    const ids = registeredClaims().map((c) => c.id);
    expect(ids).not.toContain(base.id);
    expect(ids).not.toContain(declined.id);
    expect(ids).toContain(expired.id);
    expect(ids).toContain(both.id);
  });

  it("never changes the claim that it extends", () => {
    const base = scoped("Imm").should("fail");
    const extended = base.when("declined");
    expect(base).toEqual({ id: "imm.fail", description: "Imm should fail" });
    expect(extended).not.toBe(base);
  });

  it("is plain data to JSON, to equality and to a plain-object scan, with when() hidden", () => {
    const c = scoped("Plain").should("fail").when("declined");
    expect(Object.keys(c)).toEqual(["id", "description"]);
    expect(JSON.parse(JSON.stringify(c))).toEqual({ id: c.id, description: c.description });
    expect(Object.isFrozen(c)).toBe(true);
  });

  it("records the calling file for every node of a chain", () => {
    const first = scoped("Site").should("fail");
    const second = first.when("declined");
    expect(claimSites(first)[0]).toMatch(/claims\.test\.ts$/);
    expect(claimSites(second)[0]).toMatch(/claims\.test\.ts$/);
  });

  it("types the whole sentence as a literal through scopes, expectations and conditions", () => {
    const c = scoped("Checkout").describe("Payment").should("fail the order").when("a payment is declined").when("the card is expired");
    expectTypeOf(c.description).toEqualTypeOf<"Checkout Payment should fail the order when a payment is declined and the card is expired">();
    expectTypeOf(scoped("Checkout").should("pay")).toExtend<Claim<"Checkout should pay">>();
    expectTypeOf(c).toExtend<Claim>();
    // @ts-expect-error
    expectTypeOf(c.description).toEqualTypeOf<"Checkout Payment should fail the order">();
  });
});

describe("handleKey", () => {
  it("is `<file>#<export>` for an exported claim", () => {
    expect(handleKey("src/x.claim.ts", "failedPayment")).toBe("src/x.claim.ts#failedPayment");
  });

  it("never lets a member key alias an export, or one member key another", () => {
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
