import { it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { first, second } from "./same.claim.ts";

it(
  first.description,
  satisfies(first, () => {}),
);

it(
  second.description,
  satisfies(second, () => {}),
);
