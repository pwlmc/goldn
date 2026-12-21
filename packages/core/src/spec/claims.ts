import type { Claim, ClaimId, ClaimOptions } from "./types.ts";

const REGISTRY_KEY = Symbol.for("goldn.claims");
const SITES_KEY = Symbol.for("goldn.claim-sites");

type Holder = { [REGISTRY_KEY]?: Claim[]; [SITES_KEY]?: WeakMap<Claim, readonly string[]> };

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

/** Files of the call stack above the caller of `claim`, innermost first (`file://` URLs for ES modules). */
const callerFiles = (): readonly string[] => {
  const { prepareStackTrace, stackTraceLimit } = Error;
  Error.prepareStackTrace = (_, frames) => frames;
  Error.stackTraceLimit = STACK_DEPTH;
  const holder: { stack?: unknown } = {};
  Error.captureStackTrace(holder, claim);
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

/** Declares a claim, registers it for discovery, and returns it as a handle for `satisfies`. Never throws. */
export const claim = (description: string, options?: ClaimOptions): Claim => {
  const c: Claim = { id: options?.id ?? deriveClaimId(description), description };
  registry().push(c);
  siteTable().set(c, callerFiles());
  return c;
};

export const registeredClaims = (): readonly Claim[] => [...registry()];

/**
 * Files on the call stack where the claim was declared, innermost first: the module that called `claim()`, then its
 * callers. Lets discovery tell which claims file declared a claim, however it was imported. Empty when unknown.
 */
export const claimSites = (c: Claim): readonly string[] => siteTable().get(c) ?? [];
