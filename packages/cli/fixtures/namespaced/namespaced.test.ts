import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import * as claims from "./namespaced.claim.ts";

describe(claims.feature.description, () => {
  it(
    "satisfies it through the namespace",
    satisfies(claims.feature, () => {}),
  );
});
