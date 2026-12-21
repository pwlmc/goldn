export type * from "./types.ts";
export { buildRegistry } from "./registry.ts";
export { resolveDeclarations, selectClaims, testsFor } from "./graph.ts";
export { collectEvidence } from "./evidence.ts";
export { evaluateClaim } from "./status.ts";
export { buildReport } from "./report.ts";
export { serializeResults, parseResults, mergeResults } from "./results.ts";
export * from "./spec/index.ts";
