import type { Claim, ClaimId } from "./spec/index.ts";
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
  /** Claims file (posix path relative to the project root) that defines each claim, when known. */
  readonly claimFiles?: ReadonlyMap<ClaimId, string>;
}): Report => {
  const claims = input.claims.map((claim) => {
    const decls = input.declarations.filter((d) => d.claimId === claim.id);
    const report = evaluateClaim(claim, decls, collectEvidence(decls, input.results));
    const file = input.claimFiles?.get(claim.id);
    return file === undefined ? report : { ...report, file };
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
