import { describe } from "@goldn/core";

const checkout = describe("Checkout");

export const checkoutClaims = {
  successfulPayment: checkout
    .should("mark the order as paid")
    .when("the payment is approved"),
  failedPayment: checkout
    .should("mark the order as failed", { id: "failed-payment" })
    .when("the payment is declined"),
  totalFormatting: checkout.should(
    "format order totals as dollars with two decimals",
  ),
  refund: checkout
    .should("refund the order")
    .when("the order is paid")
    .when("a refund is requested"),
};
