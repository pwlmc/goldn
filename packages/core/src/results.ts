import { Either, left, right } from "ok-fp";
import type { ExecutionResult, ResultsFile } from "./types.ts";

const STATES: readonly string[] = ["passed", "failed", "skipped"];

export const serializeResults = (results: readonly ExecutionResult[]): string => {
  const file: ResultsFile = { schemaVersion: 1, results };
  return `${JSON.stringify(file, null, 2)}\n`;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const validateEntry = (v: unknown, i: number): Either<string, ExecutionResult> => {
  const bad = (why: string) => left<string, ExecutionResult>(`results[${i}]: ${why}`);
  if (!isRecord(v)) return bad("not an object");
  if (typeof v.testId !== "string") return bad("testId must be a string");
  if (typeof v.framework !== "string") return bad("framework must be a string");
  if (typeof v.state !== "string" || !STATES.includes(v.state)) return bad("state must be passed|failed|skipped");
  if (typeof v.durationMs !== "number" || !Number.isFinite(v.durationMs) || v.durationMs < 0)
    return bad("durationMs must be a finite number >= 0");
  if (v.error !== undefined && typeof v.error !== "string") return bad("error must be a string");
  if (v.claimIds !== undefined && !(Array.isArray(v.claimIds) && v.claimIds.every((c) => typeof c === "string")))
    return bad("claimIds must be a string array");
  return right<ExecutionResult, string>({
    testId: v.testId,
    framework: v.framework,
    state: v.state as ExecutionResult["state"],
    durationMs: v.durationMs,
    ...(v.error !== undefined ? { error: v.error } : {}),
    ...(v.claimIds !== undefined ? { claimIds: v.claimIds as readonly string[] } : {}),
  });
};

export const parseResults = (text: string): Either<string, readonly ExecutionResult[]> =>
  Either.tryCatch<string, unknown>(
    () => JSON.parse(text),
    (e) => `invalid JSON: ${e instanceof Error ? e.message : String(e)}`,
  ).flatMap<string, readonly ExecutionResult[]>((v) =>
    !isRecord(v) || v.schemaVersion !== 1
      ? left<string, readonly ExecutionResult[]>("unsupported schemaVersion (expected 1)")
      : !Array.isArray(v.results)
        ? left<string, readonly ExecutionResult[]>("results must be an array")
        : Either.traverse<string, { readonly v: unknown; readonly i: number }, ExecutionResult>(
            (v.results as readonly unknown[]).map((entry, i) => ({ v: entry, i })),
            ({ v: entry, i }) => validateEntry(entry, i),
          ).map<readonly ExecutionResult[]>((xs) => xs),
  );

const rank = (r: ExecutionResult): number => (r.state === "failed" ? 2 : r.state === "passed" ? 1 : 0);

/** One result per testId in first-seen order; any failure wins (so a retried failure stays failed), then pass, then skipped. */
export const mergeResults = (results: readonly ExecutionResult[]): readonly ExecutionResult[] => {
  const byId = new Map<string, ExecutionResult>();
  for (const r of results) {
    const cur = byId.get(r.testId);
    if (cur === undefined || rank(r) > rank(cur)) byId.set(r.testId, r);
  }
  return [...byId.values()];
};
