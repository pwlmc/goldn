import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import cart from "./scopes.claim.ts";
import * as all from "./scopes.claim.ts";
import { checkoutClaims as checkout } from "./scopes.claim.ts";

describe("checkout", () => {
  it(satisfies(checkout.successfulPayment), () => {});
  it(satisfies(all.checkoutClaims.failedPayment, "fails the payment"), () => {});
  it(satisfies(checkout["needs-quotes"]), () => {});
});

it(satisfies(cart.emptyCart), () => {});
