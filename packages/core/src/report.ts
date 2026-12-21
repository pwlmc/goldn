import type { Claim } from "./spec/index.ts";
import { collectEvidence } from "./evidence.ts";
import { evaluateClaim } from "./status.ts";
import type { ClaimStatus, Declaration, Diagnostic, ExecutionResult, Report } from "./types.ts";

const STATUSES: readonly ClaimStatus[] = [
  "uncovered",
  "declared",
  "passed",
  "failed",
  "inconclusive",
];

export const buildReport = (input: {
  readonly claims: readonly Claim[];
  readonly declarations: readonly Declaration[];
  readonly results: readonly ExecutionResult[];
  readonly diagnostics: readonly Diagnostic[];
}): Report => {
  const claims = input.claims.map((claim) => {
    const decls = input.declarations.filter((d) => d.claimId === claim.id);
    return evaluateClaim(claim, decls, collectEvidence(decls, input.results));
  });
  return {
    schemaVersion: 1,
    claims,
    diagnostics: input.diagnostics,
    summary: Object.fromEntries(
      STATUSES.map((s) => [s, claims.filter((c) => c.status === s).length]),
    ) as Record<ClaimStatus, number>,
  };
};
