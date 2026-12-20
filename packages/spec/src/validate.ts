import { Validation, invalid, map2, valid } from "ok-fp";
import type { Claim, SpecError } from "./types.ts";

export const CLAIM_ID_PATTERN: RegExp =
  /^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.[a-z][a-z0-9]*(-[a-z0-9]+)*)*$/;

export const isClaimId = (s: string): boolean => typeof s === "string" && CLAIM_ID_PATTERN.test(s);

const specError = (code: SpecError["code"], message: string, claimId: string | undefined): SpecError => ({
  code,
  message,
  ...(claimId === undefined ? {} : { claimId }),
});

const isRecord = (u: unknown): u is Readonly<Record<string, unknown>> =>
  typeof u === "object" && u !== null && !Array.isArray(u);

export const validateClaim = (u: unknown): Validation<SpecError, Claim> => {
  if (!isRecord(u)) return invalid(specError("invalid-shape", "claim must be an object", undefined));
  const rawId = u["id"];
  const claimId = typeof rawId === "string" ? rawId : undefined;
  const id: Validation<SpecError, string> =
    typeof rawId === "string" && isClaimId(rawId)
      ? valid(rawId)
      : invalid(specError("invalid-claim-id", `invalid claim id ${JSON.stringify(rawId) ?? "undefined"}`, claimId));
  const description: Validation<SpecError, string> =
    typeof u["description"] === "string" && u["description"].trim() !== ""
      ? valid(u["description"])
      : invalid(specError("empty-description", "description must be a non-empty string", claimId));
  return map2(id, description, (i, d): Claim => ({ id: i, description: d }));
};
