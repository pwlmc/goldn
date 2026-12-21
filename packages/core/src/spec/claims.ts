import type { Claim, ClaimId, ClaimOptions, Scope, ScopeOptions } from "./types.ts";

const REGISTRY_KEY = Symbol.for("goldn.claims");
const SITES_KEY = Symbol.for("goldn.claim-sites");

type Holder = {
  [REGISTRY_KEY]?: Claim[];
  [SITES_KEY]?: WeakMap<Claim, readonly string[]>;
};

const registry = (): Claim[] => {
  const g = globalThis as Holder;
  return (g[REGISTRY_KEY] ??= []);
};

// Kept beside the claim, not on it, so a claim stays the plain serializable `{ id, description }`.
const siteTable = (): WeakMap<Claim, readonly string[]> => {
  const g = globalThis as Holder;
  return (g[SITES_KEY] ??= new WeakMap());
};

const STACK_DEPTH = 64;

/** Files of the call stack above the caller of `above`, innermost first (`file://` URLs for ES modules). */
const callerFiles = (above: (...args: never[]) => unknown): readonly string[] => {
  const { prepareStackTrace, stackTraceLimit } = Error;
  Error.prepareStackTrace = (_, frames) => frames;
  Error.stackTraceLimit = STACK_DEPTH;
  const holder: { stack?: unknown } = {};
  Error.captureStackTrace(holder, above);
  const frames = holder.stack; // formatted lazily, so it must be read while `prepareStackTrace` is ours
  Error.prepareStackTrace = prepareStackTrace;
  Error.stackTraceLimit = stackTraceLimit;
  return Array.isArray(frames)
    ? frames.flatMap((f: NodeJS.CallSite) => {
        const name = f.getFileName();
        return typeof name === "string" ? [name] : [];
      })
    : [];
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

const register = <D extends string>(c: Claim<D>, sites: readonly string[]): Claim<D> => {
  registry().push(c);
  siteTable().set(c, sites);
  return c;
};

/** Declares a claim, registers it for discovery, and returns it as a handle for `satisfies`. Never throws. */
export const claim = <const D extends string>(description: D, options?: ClaimOptions): Claim<D> =>
  register({ id: options?.id ?? deriveClaimId(description), description }, callerFiles(claim));

const joinId = (prefix: ClaimId, segment: ClaimId): ClaimId => `${prefix}.${segment}`;

const scopeOf = (prefix: ClaimId): Scope => {
  const scopedClaim = <const D extends string>(description: D, options?: ClaimOptions): Claim<D> =>
    register({ id: joinId(prefix, options?.id ?? deriveClaimId(description)), description }, callerFiles(scopedClaim));
  const nested = (description: string, options?: ScopeOptions): Scope =>
    scopeOf(joinId(prefix, options?.id ?? deriveClaimId(description)));
  return Object.freeze({ describe: nested, claim: scopedClaim });
};

/**
 * Opens a scope for related claims. Each claim declared through it has the id `<scope>.<claim>`, and a scope opened
 * inside it adds one more segment, to any depth. A segment is `deriveClaimId(description)`, or the explicit `id` of
 * the options; an id that is not valid is reported when the claims are validated.
 */
export const describe = (description: string, options?: ScopeOptions): Scope =>
  scopeOf(options?.id ?? deriveClaimId(description));

/** `A payment succeeds` -> `a payment succeeds`; a first word with another capital (`API`, `HTTPServer`) is kept as written. */
const lowerFirst = (text: string): string => {
  const word = text.split(/\s/, 1)[0] ?? "";
  const capitals = word.match(/\p{Lu}/gu)?.length ?? 0;
  return capitals === 1 && /^\p{Lu}/u.test(word) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
};

/**
 * Test title for one or more claims: the description of one claim as written, or the descriptions joined with
 * " and ", each one after the first starting with a lowercase letter (`A payment succeeds and an order is created`).
 * Adapters and discovery share it, so a title computed from source text equals the title the runner reports.
 */
export const titleOfClaims = (items: readonly Pick<Claim, "description">[]): string =>
  items.map((c, i) => (i === 0 ? c.description : lowerFirst(c.description))).join(" and ");

// U+D800 is a lone surrogate, which a well-formed export name can never contain, so no export name can imitate it.
const MEMBER_SEPARATOR = "\uD800";

/**
 * Key of a claim handle in `Adapter.discover`'s `handles`: `<file>#<export>` for an exported claim, and for a claim
 * held by an exported object `<file>#<export><separator><member>`. The separator cannot occur in an export name, so a
 * member key never aliases an export, whatever either contains (an export named `a.b` is not member `b` of export `a`).
 */
export const handleKey = (file: string, exportName: string, member?: string): string =>
  member === undefined ? `${file}#${exportName}` : `${file}#${exportName}${MEMBER_SEPARATOR}${member}`;

export const registeredClaims = (): readonly Claim[] => [...registry()];

/**
 * Files on the call stack where the claim was declared, innermost first: the module that called `claim()` or the
 * `claim` of a scope, then its callers. Lets discovery tell which claims file declared a claim, however it was
 * imported. Empty when unknown.
 */
export const claimSites = (c: Claim): readonly string[] => siteTable().get(c) ?? [];
