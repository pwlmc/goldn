import { claim } from "@goldn/core";

// Distinct ids, identical descriptions: titling a test with either description gives both tests the same title.
export const first = claim("The totals add up", { id: "samedesc.first" });
export const second = claim("The totals add up", { id: "samedesc.second" });
