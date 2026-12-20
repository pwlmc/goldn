import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { feature } from "./b.claim.ts";

it(
  "feature b",
  satisfies(feature, () => {
    expect(1).toBe(1);
  }),
);
