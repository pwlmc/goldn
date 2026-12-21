import type { Claim, ClaimId, ClaimOptions } from "./types.ts";

const REGISTRY_KEY = Symbol.for("goldn.claims");
const SITES_KEY = Symbol.for("goldn.claim-sites");
const PACKS_KEY = Symbol.for("goldn.claim-packs");

type Holder = {
  [REGISTRY_KEY]?: Claim[];
  [SITES_KEY]?: WeakMap<Claim, readonly string[]>;
  [PACKS_KEY]?: WeakSet<object>;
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

// Every object `claims()` returned, so discovery can tell a pack from any other exported object.
const packTable = (): WeakSet<object> => {
  const g = globalThis as Holder;
  return (g[PACKS_KEY] ??= new WeakSet());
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

const register = (c: Claim, sites: readonly string[]): Claim => {
  registry().push(c);
  siteTable().set(c, sites);
  return c;
};

/** Declares a claim, registers it for discovery, and returns it as a handle for `satisfies`. Never throws. */
export const claim = (description: string, options?: ClaimOptions): Claim =>
  register({ id: options?.id ?? deriveClaimId(description), description }, callerFiles(claim));

/** `successfulPayment` -> `successful-payment`, `HTTPServer` -> `http-server`. */
const kebabCase = (key: string): string =>
  key
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/**
 * Declares a pack of claims under one name and returns them by key: `claims("checkout", { failedPayment: "…" })`
 * registers the claim `checkout.failed-payment`. The id is `<name>.<key kebab-cased>`, so it does not change when the
 * description is reworded. A key or name that makes an invalid id is reported when the claims are validated.
 */
export const claims = <const K extends string>(
  name: string,
  descriptions: Readonly<Record<K, string>>,
): Readonly<Record<K, Claim>> => {
  const sites = callerFiles(claims);
  const entries = Object.entries(descriptions as Readonly<Record<string, string>>).map(
    ([key, description]): readonly [string, Claim] => [key, register({ id: `${name}.${kebabCase(key)}`, description }, sites)],
  );
  const pack = Object.freeze(Object.fromEntries(entries) as Record<K, Claim>);
  packTable().add(pack);
  return pack;
};

/** Whether `value` is an object returned by `claims()`. */
export const isClaimPack = (value: unknown): boolean => typeof value === "object" && value !== null && packTable().has(value);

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
 * Key of a claim handle in `Adapter.discover`'s `handles`: `<file>#<export>` for an exported claim, and for a member
 * of an exported pack `<file>#<export><separator><key>`. The separator cannot occur in an export name, so a pack key
 * never aliases an export, whatever either contains (an export named `a.b` is not key `b` of pack `a`).
 */
export const handleKey = (file: string, exportName: string, member?: string): string =>
  member === undefined ? `${file}#${exportName}` : `${file}#${exportName}${MEMBER_SEPARATOR}${member}`;

export const registeredClaims = (): readonly Claim[] => [...registry()];

/**
 * Files on the call stack where the claim was declared, innermost first: the module that called `claim()`, then its
 * callers. Lets discovery tell which claims file declared a claim, however it was imported. Empty when unknown.
 */
export const claimSites = (c: Claim): readonly string[] => siteTable().get(c) ?? [];
