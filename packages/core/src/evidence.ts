import type { Declaration, Evidence, ExecutionResult } from "./types.ts";

const statusOf = (s: ExecutionResult["state"]): Evidence["status"] =>
  s === "passed" ? "passed" : s === "failed" ? "failed" : "inconclusive";

export const collectEvidence = (
  declarations: readonly Declaration[],
  results: readonly ExecutionResult[],
): readonly Evidence[] =>
  declarations.flatMap((d): readonly Evidence[] => {
    const r = results.find((x) => x.testId === d.testId);
    if (r === undefined) return [];
    const base = { claimId: d.claimId, testId: d.testId, provider: r.framework, durationMs: r.durationMs };
    return r.claimIds !== undefined && !r.claimIds.includes(d.claimId)
      ? [
          {
            ...base,
            status: "inconclusive",
            note: `runtime claim ids [${r.claimIds.join(", ")}] do not include statically declared claim ${d.claimId}`,
          },
        ]
      : [{ ...base, status: statusOf(r.state) }];
  });
