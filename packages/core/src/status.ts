import type { Claim } from "./spec/index.ts";
import type { ClaimReport, Declaration, Evidence } from "./types.ts";

const distinct = <T>(xs: readonly T[]): readonly T[] => [...new Set(xs)];

export const evaluateClaim = (
  claim: Claim,
  declarations: readonly Declaration[],
  evidence: readonly Evidence[],
): ClaimReport => {
  const declared = distinct(declarations.map((d) => d.testId));
  const ran = new Set(evidence.map((e) => e.testId));
  const notRun = declared.filter((t) => !ran.has(t));
  const done = (status: ClaimReport["status"], reasons: readonly string[]): ClaimReport => ({
    claim,
    declarations,
    evidence,
    notRun,
    status,
    reasons,
  });

  if (declarations.length === 0) return done("uncovered", ["no test declares this claim"]);
  if (evidence.length === 0)
    return done("declared", [`tests declared but none executed: ${notRun.join(", ")}`]);

  const failing = distinct(evidence.filter((e) => e.status === "failed").map((e) => e.testId));
  if (failing.length > 0) return done("failed", [`failing tests: ${failing.join(", ")}`]);

  const inconclusive = evidence.filter((e) => e.status === "inconclusive");
  const skipped = distinct(inconclusive.filter((e) => e.note === undefined).map((e) => e.testId));
  const notes = distinct(inconclusive.flatMap((e) => (e.note === undefined ? [] : [e.note])));
  const gaps = [
    ...(notRun.length > 0 ? [`declared tests not run: ${notRun.join(", ")}`] : []),
    ...(skipped.length > 0 ? [`skipped tests: ${skipped.join(", ")}`] : []),
    ...notes,
  ];
  if (gaps.length > 0) return done("inconclusive", gaps);

  return done("passed", []);
};
