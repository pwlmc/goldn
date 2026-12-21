import { Validation, invalid, valid } from "ok-fp";
import type { Claim, Json, SpecError } from "./types.ts";
import { validateClaim } from "./validate.ts";

export const claimsToJson = (claims: readonly Claim[]): Json =>
  claims.map(
    (c): Json => ({
      id: c.id,
      description: c.description,
    }),
  );

const duplicates = (claims: readonly Claim[]): readonly SpecError[] =>
  claims
    .filter((c, i) => claims.findIndex((o) => o.id === c.id) !== i)
    .map((c): SpecError => ({ code: "invalid-shape", message: `duplicate claim id "${c.id}"`, claimId: c.id }));

export const claimsFromJson = (u: unknown): Validation<SpecError, readonly Claim[]> =>
  Array.isArray(u)
    ? Validation.traverse(u as readonly unknown[], (c) => validateClaim(c)).match(
        (errors): Validation<SpecError, readonly Claim[]> => Validation.sequence(errors.map((e) => invalid<SpecError, Claim>(e))).map<readonly Claim[]>((xs) => xs),
        (claims): Validation<SpecError, readonly Claim[]> => {
          const dups = duplicates(claims);
          return dups.length === 0
            ? valid<readonly Claim[], SpecError>(claims)
            : Validation.sequence(dups.map((e) => invalid<SpecError, Claim>(e))).map<readonly Claim[]>((xs) => xs);
        },
      )
    : invalid<SpecError, readonly Claim[]>({ code: "invalid-shape", message: "claims JSON must be an array" });
