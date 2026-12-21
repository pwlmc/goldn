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

type JoinAnd<C extends readonly string[]> = C extends readonly [infer H extends string, ...infer R extends readonly string[]]
  ? R extends readonly []
    ? H
    : `${H} and ${JoinAnd<R>}`
  : string;

export type ExpectationText<S extends string, E extends string, C extends readonly string[]> = C extends readonly []
  ? `${S} should ${E}`
  : `${S} should ${E} when ${JoinAnd<C>}`;

export type Expectation<S extends string, E extends string, C extends readonly string[]> = Claim<ExpectationText<S, E, C>> & {
  readonly when: <const W extends string>(condition: W) => Expectation<S, E, readonly [...C, W]>;
};

export type Scope<S extends string = string> = {
  readonly describe: <const N extends string>(description: N, options?: ScopeOptions) => Scope<`${S} ${N}`>;
  readonly claim: <const D extends string>(description: D, options?: ClaimOptions) => Claim<D>;
  readonly should: <const E extends string>(expected: E, options?: ClaimOptions) => Expectation<S, E, readonly []>;
};

export type SpecError = {
  readonly code:
    | "invalid-claim-id"
    | "empty-description"
    | "invalid-shape";
  readonly message: string;
  readonly claimId?: ClaimId;
};
