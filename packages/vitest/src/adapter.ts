import type { Adapter } from "@goldn/core";
import { discover } from "./discover.ts";

export const vitestAdapter: Adapter = { name: "vitest", discover };
