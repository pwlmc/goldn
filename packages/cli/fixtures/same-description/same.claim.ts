import { claim } from "@goldn/core";

// Distinct ids, identical descriptions: a title generated from either description would fit both claims.
export const first = claim("The totals add up", { id: "samedesc.first" });
export const second = claim("The totals add up", { id: "samedesc.second" });
