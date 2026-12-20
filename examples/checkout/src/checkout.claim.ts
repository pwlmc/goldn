import { claim } from "@goldn/spec";

export const successfulPayment = claim("An approved payment marks the order as paid");

export const failedPayment = claim("A declined payment marks the order as failed", {
  id: "checkout.failed-payment",
});

export const totalFormatting = claim("Order totals are formatted as dollars with two decimals");

export const refund = claim("A paid order can be refunded");
