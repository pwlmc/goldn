/**
 * goldn spec — framework-neutral, serializable specification types.
 * CONTRACT: shared by every package. Do not change shapes without updating all consumers.
 */

/**
 * Stable claim identifier: dot-separated segments, each lowercase kebab-case
 * (`^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.[a-z][a-z0-9]*(-[a-z0-9]+)*)*$`), e.g. "checkout.successful-payment".
 */
export type ClaimId = string;

export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json };

export type Claim<D extends string = string> = {
  readonly id: ClaimId;
  readonly description: D;
};

/** Arguments of `claim(description, options)`. `id` defaults to `deriveClaimId(description)`. */
export type ClaimOptions = {
  /**
   * Explicit stable id; set it when the description may be reworded without renaming the claim. For a claim declared
   * through a scope it is the segment after the scope's prefix.
   */
  readonly id?: ClaimId;
};

/** Arguments of `describe(description, options)`. `id` defaults to `deriveClaimId(description)`. */
export type ScopeOptions = {
  /** Explicit stable id segment of the scope; set it when the description may be reworded without renaming its claims. */
  readonly id?: ClaimId;
};

/** A group of claims whose ids share a prefix. Scopes nest without limit, and each level adds one segment to the prefix. */
export type Scope = {
  readonly describe: (description: string, options?: ScopeOptions) => Scope;
  readonly claim: <const D extends string>(description: D, options?: ClaimOptions) => Claim<D>;
};

/** A structural problem found while validating specification data. */
export type SpecError = {
  readonly code:
    | "invalid-claim-id"
    | "empty-description"
    | "invalid-shape";
  readonly message: string;
  readonly claimId?: ClaimId;
};
