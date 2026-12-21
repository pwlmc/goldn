import { describe } from "@goldn/core";

const checkout = describe("Checkout");

export const checkoutClaims = {
  successfulPayment: checkout.claim("An approved payment marks the order as paid"),
  failedPayment: checkout.claim("A declined payment marks the order as failed", { id: "failed-payment" }),
  totalFormatting: checkout.claim("Order totals are formatted as dollars with two decimals"),
  refund: checkout.claim("A paid order can be refunded"),
};
