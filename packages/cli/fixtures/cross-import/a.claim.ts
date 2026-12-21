import { claim } from "@goldn/core";

// `a` sorts first, so it loads first and evaluates `b.claim.ts` (and registers its claim) as a side effect.
export { fromB } from "./b.claim.ts";

export const fromA = claim("Claim declared in a", { id: "cross.a" });
