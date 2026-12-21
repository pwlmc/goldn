import { describe, it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { titled } from "./described.claim.ts";

describe(titled.description, () => {
  it(
    titled.description,
    satisfies(titled, () => {}),
  );
});
