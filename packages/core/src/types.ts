/**
 * @goldn/core — registry, claim graph, evidence and status types.
 * CONTRACT: shared by every package. Framework-neutral: no vitest/playwright here.
 */
import type { TaskEither } from "ok-fp";
import type { Claim, ClaimId } from "./spec/index.ts";

/** Claims indexed by id. Built by `buildRegistry`; ids are unique. */
export type Registry = {
  readonly claims: readonly Claim[];
  readonly byId: ReadonlyMap<ClaimId, Claim>;
};

/**
 * Stable test identity: `<posix path relative to project root>::<full test name>`,
 * where full name = enclosing describe titles + test title joined by " > ".
 */
export type TestId = string;

/**
 * A test's *declaration* of responsibility for a claim (from `satisfies()`).
 * Says nothing about execution or correctness.
 */
export type Declaration = {
  readonly claimId: ClaimId;
  readonly testId: TestId;
  /** Adapter/framework name, e.g. "vitest". */
  readonly framework: string;
  /** Posix path relative to project root. */
  readonly file: string;
  /** Full test name (describe titles + title joined by " > "). */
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

/** Native runner outcome for one test, normalized. Execution result != evidence. */
export type ExecutionResult = {
  readonly testId: TestId;
  readonly framework: string;
  readonly state: "passed" | "failed" | "skipped";
  readonly durationMs: number;
  readonly error?: string;
  /**
   * Claim ids the test reported at run time, as a cross-check of the static declaration. Adapters that can report
   * them set it; the Vitest reporter does not. Absent when the runner could not report it.
   */
  readonly claimIds?: readonly ClaimId[];
};

/** One (claim, test) pairing for which the test actually produced a result. */
export type Evidence = {
  readonly claimId: ClaimId;
  readonly testId: TestId;
  /** Evidence provider name (the adapter name, e.g. "vitest"). */
  readonly provider: string;
  /** passed/failed from the run; "inconclusive" when skipped. */
  readonly status: "passed" | "failed" | "inconclusive";
  /** Why the status is not a plain run outcome (e.g. runtime claim ids disagree with the static declaration). */
  readonly note?: string;
  /** How long the test took in its own run. */
  readonly durationMs: number;
};

/**
 * - uncovered:    no test declares the claim.
 * - declared:     tests declare it, but no execution result exists for any of them.
 * - passed:       all declared tests ran and passed. Passing tests are the only evidence goldn has; this is NOT a proof.
 * - failed:       any evidence failed.
 * - inconclusive: some evidence skipped / some declared tests did not run, or runtime claim ids disagree with the declaration.
 * `proven` is reserved for formal proof and is never produced here.
 */
export type ClaimStatus =
  | "uncovered"
  | "declared"
  | "passed"
  | "failed"
  | "inconclusive";

export type ClaimReport = {
  readonly claim: Claim;
  /** Posix path, relative to the project root, of the claims file that defines the claim. Absent when unknown. */
  readonly file?: string;
  readonly status: ClaimStatus;
  readonly declarations: readonly Declaration[];
  readonly evidence: readonly Evidence[];
  /** Declared test ids with no execution result. */
  readonly notRun: readonly TestId[];
  /** Human-readable explanations for the status; empty for `passed`. */
  readonly reasons: readonly string[];
};

export type Report = {
  readonly schemaVersion: 1;
  readonly claims: readonly ClaimReport[];
  readonly diagnostics: readonly Diagnostic[];
  readonly summary: Readonly<Record<ClaimStatus, number>>;
};

/** Which claims a run is about. Absent claimIds = all claims. */
export type Selection = {
  readonly claimIds?: readonly ClaimId[];
};

/**
 * Framework adapter: statically finds `satisfies` declarations. It never runs tests; test execution
 * happens in the project's own CI processes, whose reporters write a `ResultsFile` (see below).
 * `handles` maps `<posix path of the claims file relative to root>#<export name>` (e.g.
 * "src/checkout.claim.ts#successfulPayment") to the claim that export holds (its id and description). A claim held
 * by an exported object (`export const checkoutClaims = { failedPayment: checkout.claim("…") }`) has its own key, one
 * per member. Build keys with `handleKey(file, exportName, member?)`: it keeps an export and a member distinct,
 * whatever either contains. Adapters resolve a test's claim-handle reference to a key via its actual import binding,
 * never by bare name.
 */
export type Adapter = {
  readonly name: string;
  readonly discover: (root: string, handles: ReadonlyMap<string, Claim>) => TaskEither<string, AdapterDiscovery>;
};

/**
 * Framework-neutral results file written by a runner reporter (one file per test process / shard) and
 * consumed by `goldn evidence`. Several files are merged by `mergeResults`.
 */
export type ResultsFile = {
  readonly schemaVersion: 1;
  readonly results: readonly ExecutionResult[];
};

export type AdapterDiscovery = {
  readonly declarations: readonly Declaration[];
  readonly diagnostics: readonly Diagnostic[];
};
