import { claim } from "@goldn/core";

export { fromB } from "./b.claim.ts";

export const fromA = claim("Claim declared in a", { id: "cross.a" });
