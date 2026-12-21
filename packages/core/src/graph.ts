import { left, right } from "ok-fp";
import type { Either } from "ok-fp";
import type { Claim } from "./spec/index.ts";
import type { Declaration, Diagnostic, Registry, Selection } from "./types.ts";

type State = {
  readonly declarations: readonly Declaration[];
  readonly diagnostics: readonly Diagnostic[];
};

const step = (registry: Registry) => (state: State, d: Declaration): State =>
  !registry.byId.has(d.claimId)
    ? {
        declarations: state.declarations,
        diagnostics: [
          ...state.diagnostics,
          {
            severity: "error",
            code: "unknown-claim",
            message: `test "${d.testId}" declares unknown claim "${d.claimId}"`,
            claimId: d.claimId,
            file: d.file,
          },
        ],
      }
    : state.declarations.some((x) => x.claimId === d.claimId && x.testId === d.testId)
      ? {
          declarations: state.declarations,
          diagnostics: [
            ...state.diagnostics,
            {
              severity: "error",
              code: "duplicate-reference",
              message: `test "${d.testId}" declares claim "${d.claimId}" more than once`,
              claimId: d.claimId,
              file: d.file,
            },
          ],
        }
      : { declarations: [...state.declarations, d], diagnostics: state.diagnostics };

export const resolveDeclarations = (
  registry: Registry,
  declarations: readonly Declaration[],
): State => declarations.reduce<State>(step(registry), { declarations: [], diagnostics: [] });

export const selectClaims = (
  registry: Registry,
  selection: Selection,
): Either<string, readonly Claim[]> => {
  const unknown = (selection.claimIds ?? []).filter((id) => !registry.byId.has(id));
  return unknown.length > 0
    ? left<string, readonly Claim[]>(`unknown claim id(s): ${unknown.join(", ")}`)
    : right<readonly Claim[], string>(
        registry.claims.filter(
          (c) => selection.claimIds === undefined || selection.claimIds.includes(c.id),
        ),
      );
};

export const testsFor = (
  declarations: readonly Declaration[],
  claims: readonly Claim[],
): readonly Declaration[] => {
  const ids = new Set(claims.map((c) => c.id));
  return declarations
    .filter((d) => ids.has(d.claimId))
    .filter((d, i, all) => all.findIndex((x) => x.testId === d.testId) === i);
};
