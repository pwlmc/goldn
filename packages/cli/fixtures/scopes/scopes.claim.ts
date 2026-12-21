import { describe } from "@goldn/core";

const checkout = describe("Checkout");
const payments = checkout.describe("Payments");

export const checkoutClaims = {
  successfulPayment: payments.claim("A successful payment completes the checkout", { id: "successful" }),
  failedPayment: payments.claim("A failed payment leaves the order unpaid", { id: "failed" }),
  "needs-quotes": checkout.claim("Needs quotes"),
};

export const refund = checkout.claim("A paid order can be refunded", { id: "refund" });

export default {
  emptyCart: describe("Cart").claim("An empty cart cannot be checked out", { id: "empty-cart" }),
};
