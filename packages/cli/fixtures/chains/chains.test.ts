import { it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { declined, expired } from "./chains.claim.ts";

it(satisfies(declined), () => {});
it(satisfies(expired), () => {});
