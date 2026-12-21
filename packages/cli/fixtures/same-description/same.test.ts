import { it } from "vitest";
import { satisfies } from "@goldn/vitest";
import { first, second } from "./same.claim.ts";

it(satisfies(first), () => {});

it(satisfies(second), () => {});
