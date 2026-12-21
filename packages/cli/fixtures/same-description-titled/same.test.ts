import { it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { first, second } from "./same.claim.ts";

it(satisfies(first, "totals add up in the cart"), () => {});

it(satisfies(second, "totals add up in the invoice"), () => {});
