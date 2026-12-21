import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";

const feature = "shadowed.feature";

it(satisfies(feature as never, "shadowed handle"), () => {
  expect(1).toBe(1);
});
