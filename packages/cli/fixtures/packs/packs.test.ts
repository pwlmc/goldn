import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import cart from "./packs.claim.ts";
import * as all from "./packs.claim.ts";
import { checkoutClaims as checkout } from "./packs.claim.ts";

describe("checkout", () => {
  it(checkout.successfulPayment.description, satisfies(checkout.successfulPayment, () => {}));
  it("fails the payment", satisfies(all.checkoutClaims.failedPayment, () => {}));
  it("quotes the key", satisfies(checkout["needs-quotes"], () => {}));
});

it("rejects an empty cart", satisfies(cart.emptyCart, () => {}));
