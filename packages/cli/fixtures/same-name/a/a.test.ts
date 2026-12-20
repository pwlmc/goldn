import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { feature } from "./a.claim.ts";

it(
  "feature a",
  satisfies(feature, () => {
    expect(1).toBe(2);
  }),
);
