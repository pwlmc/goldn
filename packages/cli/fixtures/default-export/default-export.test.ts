import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import feature from "./default-export.claim.ts";

describe(feature.description, () => {
  it(
    "satisfies it through the default import",
    satisfies(feature, () => {}),
  );
});
