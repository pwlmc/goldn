import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { brokenFeature } from "./failing.claim.ts";

it(
  "broken feature",
  satisfies(brokenFeature, () => {
    expect(1 + 1).toBe(3);
  }),
);
