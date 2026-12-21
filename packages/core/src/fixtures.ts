import type { Claim } from "./spec/index.ts";
import type { Declaration, Evidence, ExecutionResult } from "./types.ts";

export const claim = (id: string): Claim => ({ id, description: id });
export const decl = (claimId: string, testId: string): Declaration => ({
  claimId,
  testId,
  framework: "vitest",
  file: "a.test.ts",
  name: testId,
});
export const ev = (
  claimId: string,
  testId: string,
  status: Evidence["status"],
  provider = "vitest",
): Evidence => ({ claimId, testId, provider, status, durationMs: 1 });
export const res = (testId: string, state: ExecutionResult["state"]): ExecutionResult => ({
  testId,
  framework: "vitest",
  state,
  durationMs: 1,
});
