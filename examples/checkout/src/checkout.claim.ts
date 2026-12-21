import { claims } from "@goldn/core";

export const checkout = claims("checkout", {
  successfulPayment: "An approved payment marks the order as paid",
  failedPayment: "A declined payment marks the order as failed",
  totalFormatting: "Order totals are formatted as dollars with two decimals",
  refund: "A paid order can be refunded",
});
