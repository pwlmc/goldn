import { describe, expect, expectTypeOf, it } from "vitest";
import { satisfies } from "./satisfies.ts";
import type { Claim } from "@goldn/core";

const mk = (id: string, description = "d"): Claim => ({ id, description }) as unknown as Claim;
const ab = mk("a.b", "A payment succeeds");
const cd = mk("c.d", "An order is created");

describe("satisfies title", () => {
  it("is the description of one claim, as written", () => {
    expect(satisfies(ab)).toBe("A payment succeeds");
    expect(satisfies([ab])).toBe("A payment succeeds");
  });
  it("joins the descriptions of several claims with and, lowercasing the first letter of each after the first", () => {
    expect(satisfies([ab, cd])).toBe("A payment succeeds and an order is created");
    expect(satisfies([ab, cd, mk("e.f", "The cart is emptied")])).toBe(
      "A payment succeeds and an order is created and the cart is emptied",
    );
  });
  it("uses a given title as written, without generating one", () => {
    expect(satisfies(ab, "Payment: happy path")).toBe("Payment: happy path");
    expect(satisfies([ab, cd], "Checkout")).toBe("Checkout");
  });
});

describe("satisfies result type", () => {
  const one = { id: "t.one", description: "One thing" } as const;
  const two = { id: "t.two", description: "Another thing" } as const;

  it("is the description for one claim, the given title when there is one, and string otherwise", () => {
    expectTypeOf(satisfies(one)).toEqualTypeOf<"One thing">();
    expectTypeOf(satisfies(one, "A title")).toEqualTypeOf<"A title">();
    expectTypeOf(satisfies([one, two])).toEqualTypeOf<string>();
    expectTypeOf(satisfies(ab)).toEqualTypeOf<string>();
  });
});

describe("satisfies validation", () => {
  it("rejects empty lists", () => {
    expect(() => satisfies([])).toThrow(/no claim ids/);
  });
  it("lists every problem in one error", () => {
    expect(() => satisfies([mk("Bad"), ab, ab])).toThrow(/malformed claim id "Bad".*duplicate claim id "a.b"/);
  });
  it("rejects string ids at runtime, reporting all problems together", () => {
    expect(() => satisfies("a.b" as never)).toThrow(/claim reference must be a claim handle, got string "a\.b"/);
    expect(() => satisfies([ab, "c.d", 5, null] as never)).toThrow(
      /got string "c\.d"; claim reference must be a claim handle, got number; claim reference must be a claim handle, got null/,
    );
    expect(() => satisfies(["x.y", mk("Bad")] as never)).toThrow(/got string "x\.y"; malformed claim id "Bad"/);
  });
  it("rejects the removed wrapper form, which passed a test function as the second argument", () => {
    expect(() => satisfies(ab, (() => 1) as never)).toThrow(/does not wrap a test function; write it\(satisfies\(claim\), fn\)/);
  });
  it("rejects a title that is empty or not a string, together with other problems", () => {
    expect(() => satisfies(ab, "  ")).toThrow(/title must be a non-empty string, got an empty string/);
    expect(() => satisfies(ab, 5 as never)).toThrow(/title must be a non-empty string, got number/);
    expect(() => satisfies([ab, ab], "")).toThrow(/duplicate claim id "a.b"; title must be a non-empty string/);
  });
});
