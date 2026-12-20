import { expect, it } from "vitest";
import { satisfies } from "@goldn/vitest";

// Not imported from the claims module: a same-named local must never resolve to the claim handle.
const feature = "shadowed.feature";

it(
  "shadowed handle",
  satisfies(feature as never, () => {
    expect(1).toBe(1);
  }),
);
