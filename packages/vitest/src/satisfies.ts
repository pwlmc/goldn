import { Either, left, right } from "ok-fp";
import { isClaimId, titleOfClaims, type Claim } from "@goldn/core";

const isHandle = (r: unknown): r is Claim =>
  typeof r === "object" && r !== null && "id" in r && typeof r.id === "string";

const describeRef = (r: unknown): string =>
  `claim reference must be a claim handle, got ${typeof r === "string" ? `string ${JSON.stringify(r)}` : r === null ? "null" : typeof r}`;

const describeTitle = (title: unknown): string =>
  typeof title === "function"
    ? "satisfies() returns the test title and does not wrap a test function; write it(satisfies(claim), fn)"
    : `title must be a non-empty string, got ${typeof title === "string" ? "an empty string" : typeof title}`;

/** Pure: every problem with the arguments of `satisfies`, claim references first, then the title. */
const problemsOf = (refs: readonly unknown[], title: unknown): readonly string[] => {
  const ids = refs.filter(isHandle).map((h) => h.id);
  return [
    ...(refs.length === 0 ? ["no claim ids given"] : []),
    ...refs.filter((r) => !isHandle(r)).map(describeRef),
    ...ids.filter((id) => !isClaimId(id)).map((id) => `malformed claim id ${JSON.stringify(id)}`),
    ...ids
      .filter((id, i) => ids.indexOf(id) !== i)
      .filter((id, i, dups) => dups.indexOf(id) === i)
      .map((id) => `duplicate claim id ${JSON.stringify(id)}`),
    ...(title === undefined || (typeof title === "string" && title.trim() !== "") ? [] : [describeTitle(title)]),
  ];
};

const validate = (refs: readonly unknown[], title: unknown): Either<string, readonly Claim[]> => {
  const problems = problemsOf(refs, title);
  return problems.length === 0
    ? right<readonly Claim[], string>(refs as readonly Claim[])
    : left<string, readonly Claim[]>(`satisfies(): ${problems.join("; ")}`);
};

/**
 * The title of a test that is responsible for the claims: `it(satisfies(claim), () => { … })`. Without `title` it is
 * generated from the claim descriptions (`titleOfClaims`); a given `title` is used as written.
 * Declaration only: nothing here marks a claim as passed. Goldn finds the declaration in the source, and the test's
 * result is matched to it by that title.
 *
 * The result is typed as the description for one claim without a title, and as the title when you pass a literal one.
 */
export function satisfies<const D extends string>(claimRef: Claim<D>): D;
export function satisfies<const T extends string>(claimRefs: Claim | readonly Claim[], title: T): T;
export function satisfies(claimRefs: Claim | readonly Claim[], title?: string): string;
export function satisfies(claimRefs: Claim | readonly Claim[], title?: string): string {
  const refs: readonly unknown[] = Array.isArray(claimRefs) ? claimRefs : [claimRefs];
  return validate(refs, title).match(
    (message) => {
      throw new Error(message);
    },
    (claims) => title ?? titleOfClaims(claims),
  );
}
