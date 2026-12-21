import type { TaskEither } from "ok-fp";
import type { Claim, ClaimId } from "./spec/index.ts";

export type Registry = {
  readonly claims: readonly Claim[];
  readonly byId: ReadonlyMap<ClaimId, Claim>;
};

export type TestId = string;

export type Declaration = {
  readonly claimId: ClaimId;
  readonly testId: TestId;
  readonly framework: string;
  readonly file: string;
  readonly name: string;
  readonly line?: number;
};

export type Diagnostic = {
  readonly severity: "error" | "warning";
  readonly code:
    | "duplicate-claim"
    | "invalid-claim"
    | "unknown-claim"
    | "duplicate-reference"
    | "unresolvable-declaration"
    | "duplicate-test-title"
    | "load-failure"
    | "adapter-failure"
    | "invalid-results";
  readonly message: string;
  readonly claimId?: ClaimId;
  readonly file?: string;
};

export type ExecutionResult = {
  readonly testId: TestId;
  readonly framework: string;
  readonly state: "passed" | "failed" | "skipped";
  readonly durationMs: number;
  readonly error?: string;
  readonly claimIds?: readonly ClaimId[];
};

export type Evidence = {
  readonly claimId: ClaimId;
  readonly testId: TestId;
  readonly provider: string;
  readonly status: "passed" | "failed" | "inconclusive";
  readonly note?: string;
  readonly durationMs: number;
};

export type ClaimStatus =
  | "uncovered"
  | "declared"
  | "passed"
  | "failed"
  | "inconclusive";

export type ClaimReport = {
  readonly claim: Claim;
  readonly file?: string;
  readonly status: ClaimStatus;
  readonly declarations: readonly Declaration[];
  readonly evidence: readonly Evidence[];
  readonly notRun: readonly TestId[];
  readonly reasons: readonly string[];
};

export type Report = {
  readonly schemaVersion: 1;
  readonly claims: readonly ClaimReport[];
  readonly diagnostics: readonly Diagnostic[];
  readonly summary: Readonly<Record<ClaimStatus, number>>;
};

export type Selection = {
  readonly claimIds?: readonly ClaimId[];
};

export type Adapter = {
  readonly name: string;
  readonly discover: (root: string, handles: ReadonlyMap<string, Claim>) => TaskEither<string, AdapterDiscovery>;
};

export type ResultsFile = {
  readonly schemaVersion: 1;
  readonly results: readonly ExecutionResult[];
};

export type AdapterDiscovery = {
  readonly declarations: readonly Declaration[];
  readonly diagnostics: readonly Diagnostic[];
};
