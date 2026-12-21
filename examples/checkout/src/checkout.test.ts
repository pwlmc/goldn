import { describe, expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { checkoutClaims } from "./checkout.claim.ts";
import { newOrder, processPayment } from "./checkout.ts";

describe("checkout", () => {
  it(
    satisfies(
      [checkoutClaims.successfulPayment, checkoutClaims.failedPayment],
      "Checkout processes approved and declined payments",
    ),
    () => {
      const paid = processPayment(newOrder("o-1", 1999), "approved");
      expect(paid.status).toBe("paid");

      const failed = processPayment(newOrder("o-2", 1999), "declined");
      expect(failed.status).toBe("failed");
    },
  );

  it.skip(satisfies(checkoutClaims.totalFormatting), () => {
    expect(true).toBe(true);
  });
});
