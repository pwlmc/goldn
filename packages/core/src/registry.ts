import { validateClaim } from "./spec/index.ts";
import type { Claim } from "./spec/index.ts";
import type { Diagnostic, Registry } from "./types.ts";

type State = { readonly claims: readonly Claim[]; readonly diagnostics: readonly Diagnostic[] };

const step = (state: State, raw: Claim): State =>
  validateClaim(raw).match<State>(
    (errors) => ({
      claims: state.claims,
      diagnostics: [
        ...state.diagnostics,
        {
          severity: "error",
          code: "invalid-claim",
          message: `invalid claim: ${errors.map((e) => e.message).join("; ")}`,
          ...(typeof raw?.id === "string" ? { claimId: raw.id } : {}),
        },
      ],
    }),
    (claim) =>
      state.claims.some((c) => c.id === claim.id)
        ? {
            claims: state.claims,
            diagnostics: [
              ...state.diagnostics,
              {
                severity: "error",
                code: "duplicate-claim",
                message: `duplicate claim id "${claim.id}"; first definition wins`,
                claimId: claim.id,
              },
            ],
          }
        : { claims: [...state.claims, claim], diagnostics: state.diagnostics },
  );

export const buildRegistry = (
  claims: readonly Claim[],
): { readonly registry: Registry; readonly diagnostics: readonly Diagnostic[] } => {
  const { claims: kept, diagnostics } = claims.reduce<State>(step, { claims: [], diagnostics: [] });
  return {
    registry: { claims: kept, byId: new Map(kept.map((c) => [c.id, c] as const)) },
    diagnostics,
  };
};
