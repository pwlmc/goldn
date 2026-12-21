import { claims } from "@goldn/core";

export const checkoutClaims = claims("checkout", {
  successfulPayment: "A successful payment completes the checkout",
  failedPayment: "A failed payment leaves the order unpaid",
  refund: "A paid order can be refunded",
  "needs-quotes": "A key that is not an identifier is reached with brackets",
});

export default claims("cart", {
  emptyCart: "An empty cart cannot be checked out",
});
