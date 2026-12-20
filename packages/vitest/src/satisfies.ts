import { Either, left, right } from "ok-fp";
import { isClaimId, type Claim } from "@goldn/spec";

type TaskLike = { readonly meta?: Record<string, unknown> };
type CtxLike = { readonly task?: TaskLike };

/** Pure: all problems with a claim id list, as one Either. */
export const validateIds = (ids: readonly string[]): Either<string, readonly string[]> => {
  const problems = [
    ...(ids.length === 0 ? ["no claim ids given"] : []),
    ...ids.filter((id) => !isClaimId(id)).map((id) => `malformed claim id ${JSON.stringify(id)}`),
    ...ids
      .filter((id, i) => ids.indexOf(id) !== i)
      .filter((id, i, dups) => dups.indexOf(id) === i)
      .map((id) => `duplicate claim id ${JSON.stringify(id)}`),
  ];
  return problems.length === 0
    ? right<readonly string[], string>(ids)
    : left<string, readonly string[]>(`satisfies(): ${problems.join("; ")}`);
};

const isHandle = (r: unknown): r is Claim =>
  typeof r === "object" && r !== null && "id" in r && typeof r.id === "string";

const describeRef = (r: unknown): string =>
  `claim reference must be a claim handle, got ${typeof r === "string" ? `string ${JSON.stringify(r)}` : r === null ? "null" : typeof r}`;

/** Pure: validates claim references; non-handles and id problems reported together. */
const validateRefs = (refs: readonly unknown[]): Either<string, readonly string[]> => {
  const nonHandles = refs.filter((r) => !isHandle(r)).map(describeRef);
  return validateIds(refs.filter(isHandle).map((h) => h.id)).match(
    (message) =>
      left<string, readonly string[]>(
        nonHandles.length === 0 ? message : `satisfies(): ${[...nonHandles, message.slice("satisfies(): ".length)].join("; ")}`,
      ),
    (ids) =>
      nonHandles.length === 0
        ? right<readonly string[], string>(ids)
        : left<string, readonly string[]>(`satisfies(): ${nonHandles.join("; ")}`),
  );
};

const publish = (ctx: unknown, claims: readonly string[]): void => {
  const task = (ctx as CtxLike | null | undefined)?.task;
  if (task?.meta !== undefined) task.meta.goldn = { claims };
};

/**
 * Declares that a test is responsible for the claims.
 * Declaration only: nothing here marks a claim as passed.
 */
export const satisfies = <C>(
  claimRefs: Claim | readonly Claim[],
  fn: (ctx: C) => unknown,
): ((ctx: C) => Promise<unknown>) => {
  const refs: readonly unknown[] = Array.isArray(claimRefs) ? claimRefs : [claimRefs];
  const claims = validateRefs(refs).match(
    (message) => {
      throw new Error(message);
    },
    (ids) => ids,
  );
  return async (ctx: C) => {
    publish(ctx, claims);
    return await fn(ctx);
  };
};
