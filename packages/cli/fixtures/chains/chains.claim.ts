import { describe } from "@goldn/core";

const checkout = describe("Checkout");
const failure = checkout.should("fail the order");

export const declined = failure.when("the payment is declined");
export const expired = failure.when("the card is expired").when("the retry limit is reached");
export const plain = checkout.should("keep the cart");
