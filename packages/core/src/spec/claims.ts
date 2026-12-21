import type { Claim, ClaimId, ClaimOptions, Scope, ScopeOptions } from "./types.ts";

const REGISTRY_KEY = Symbol.for("goldn.claims");
const SITES_KEY = Symbol.for("goldn.claim-sites");
const SUPERSEDED_KEY = Symbol.for("goldn.claim-superseded");

type Holder = {
  [REGISTRY_KEY]?: Claim[];
  [SITES_KEY]?: WeakMap<Claim, readonly string[]>;
  [SUPERSEDED_KEY]?: WeakSet<Claim>;
};

const registry = (): Claim[] => {
  const g = globalThis as Holder;
  return (g[REGISTRY_KEY] ??= []);
};

const siteTable = (): WeakMap<Claim, readonly string[]> => {
  const g = globalThis as Holder;
  return (g[SITES_KEY] ??= new WeakMap());
};

const supersededSet = (): WeakSet<Claim> => {
  const g = globalThis as Holder;
  return (g[SUPERSEDED_KEY] ??= new WeakSet());
};

const STACK_DEPTH = 64;

const callerFiles = (above: (...args: never[]) => unknown): readonly string[] => {
  const { prepareStackTrace, stackTraceLimit } = Error;
  Error.prepareStackTrace = (_, frames) => frames;
  Error.stackTraceLimit = STACK_DEPTH;
  const holder: { stack?: unknown } = {};
  Error.captureStackTrace(holder, above);
  const frames = holder.stack;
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

const register = <C extends Claim>(c: C, sites: readonly string[]): C => {
  registry().push(c);
  siteTable().set(c, sites);
  return c;
};

export const claim = <const D extends string>(description: D, options?: ClaimOptions): Claim<D> =>
  register({ id: options?.id ?? deriveClaimId(description), description }, callerFiles(claim));

const joinId = (prefix: ClaimId, segment: ClaimId): ClaimId => `${prefix}.${segment}`;

type Link = Claim & { readonly when: (condition: string) => Link };

type Chain = {
  readonly prefix: ClaimId;
  readonly subject: string;
  readonly expected: string;
  readonly conditions: readonly string[];
  readonly pinned: ClaimId | undefined;
};

const behaviour = (chain: Chain): string =>
  chain.conditions.length === 0 ? chain.expected : `${chain.expected} when ${chain.conditions.join(" and ")}`;

const withWhen = (c: Claim, when: Link["when"]): Link =>
  Object.defineProperty(c, "when", { value: when, enumerable: false }) as Link;

const link = (chain: Chain, above: (...args: never[]) => unknown): Link => {
  const text = behaviour(chain);
  const when = (condition: string): Link => {
    const next = link({ ...chain, conditions: [...chain.conditions, condition] }, when);
    supersededSet().add(self);
    return next;
  };
  const self: Link = register(
    Object.freeze(
      withWhen(
        { id: joinId(chain.prefix, chain.pinned ?? deriveClaimId(text)), description: `${chain.subject} should ${text}` },
        when,
      ),
    ),
    callerFiles(above),
  );
  return self;
};

const scopeOf = <S extends string>(prefix: ClaimId, subject: S): Scope<S> => {
  const scopedClaim = <const D extends string>(description: D, options?: ClaimOptions): Claim<D> =>
    register({ id: joinId(prefix, options?.id ?? deriveClaimId(description)), description }, callerFiles(scopedClaim));
  const nested = <const N extends string>(description: N, options?: ScopeOptions): Scope<`${S} ${N}`> =>
    scopeOf(joinId(prefix, options?.id ?? deriveClaimId(description)), `${subject} ${description}` as const);
  const should = (expected: string, options?: ClaimOptions): Link =>
    link({ prefix, subject, expected, conditions: [], pinned: options?.id }, should);
  return Object.freeze({ describe: nested, claim: scopedClaim, should: should as Scope<S>["should"] });
};

export const describe = <const S extends string>(description: S, options?: ScopeOptions): Scope<S> =>
  scopeOf(options?.id ?? deriveClaimId(description), description);

const lowerFirst = (text: string): string => {
  const word = text.split(/\s/, 1)[0] ?? "";
  const capitals = word.match(/\p{Lu}/gu)?.length ?? 0;
  return capitals === 1 && /^\p{Lu}/u.test(word) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
};

export const titleOfClaims = (items: readonly Pick<Claim, "description">[]): string =>
  items.map((c, i) => (i === 0 ? c.description : lowerFirst(c.description))).join(" and ");

const MEMBER_SEPARATOR = "\uD800";

export const handleKey = (file: string, exportName: string, member?: string): string =>
  member === undefined ? `${file}#${exportName}` : `${file}#${exportName}${MEMBER_SEPARATOR}${member}`;

export const registeredClaims = (): readonly Claim[] => registry().filter((c) => !supersededSet().has(c));

export const claimSites = (c: Claim): readonly string[] => siteTable().get(c) ?? [];
