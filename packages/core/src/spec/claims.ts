import type { Claim, ClaimId, ClaimOptions } from "./types.ts";

const REGISTRY_KEY = Symbol.for("goldn.claims");

type Holder = { [REGISTRY_KEY]?: Claim[] };

const registry = (): Claim[] => {
  const g = globalThis as Holder;
  return (g[REGISTRY_KEY] ??= []);
};

const MAX_DERIVED_LENGTH = 80;

/**
 * Stable slug of a description: lowercase ASCII words joined by `-`, at most 80 chars, prefixed with
 * `claim-` when it would not start with a letter. Rewording the description changes the derived id.
 */
export const deriveClaimId = (description: string): ClaimId => {
  const slug = description
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_DERIVED_LENGTH)
    .replace(/-+$/g, "");
  return /^[a-z]/.test(slug) ? slug : `claim-${slug}`.replace(/-+$/g, "");
};

/** Declares a claim, registers it for discovery, and returns it as a handle for `satisfies`. Never throws. */
export const claim = (description: string, options?: ClaimOptions): Claim => {
  const c: Claim = { id: options?.id ?? deriveClaimId(description), description };
  registry().push(c);
  return c;
};

export const registeredClaims = (): readonly Claim[] => [...registry()];
