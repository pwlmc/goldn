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

export type ClaimOptions = {
  readonly id?: ClaimId;
};

export type ScopeOptions = {
  readonly id?: ClaimId;
};

export type Scope = {
  readonly describe: (description: string, options?: ScopeOptions) => Scope;
  readonly claim: <const D extends string>(description: D, options?: ClaimOptions) => Claim<D>;
};

export type SpecError = {
  readonly code:
    | "invalid-claim-id"
    | "empty-description"
    | "invalid-shape";
  readonly message: string;
  readonly claimId?: ClaimId;
};
