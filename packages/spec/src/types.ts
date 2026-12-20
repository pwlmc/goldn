/**
 * @goldn/spec — framework-neutral, serializable specification types.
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

export type Claim = {
  readonly id: ClaimId;
  readonly description: string;
};

/** Arguments of `claim(description, options)`. `id` defaults to `deriveClaimId(description)`. */
export type ClaimOptions = {
  /** Explicit stable id; set it when the description may be reworded without renaming the claim. */
  readonly id?: ClaimId;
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
