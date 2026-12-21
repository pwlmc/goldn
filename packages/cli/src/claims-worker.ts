import { claimSites, registeredClaims } from "@goldn/core";
import type { Claim } from "@goldn/core";
import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

type Failure = { readonly file: string; readonly message: string };
type Loaded = { readonly file: string; readonly exports: readonly (readonly [string, unknown])[]; readonly failure?: Failure };

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const load = (file: string): Promise<Loaded> =>
  (import(pathToFileURL(file).href) as Promise<Readonly<Record<string, unknown>>>).then(
    (mod): Loaded => ({ file, exports: Object.entries(mod) }),
    (e: unknown): Loaded => ({ file, exports: [], failure: { file, message: errMsg(e) } }),
  );

const files = process.argv.slice(2);
const loaded: readonly Loaded[] = await files.reduce<Promise<readonly Loaded[]>>(
  async (acc, f) => [...(await acc), await load(f)],
  Promise.resolve([]),
);

const claims: readonly Claim[] = registeredClaims();
type Handle = { readonly file: string; readonly name: string; readonly member?: string; readonly claim: Claim };
const registered = (value: unknown): Claim | undefined => claims.find((c) => c === value);
const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const handles = loaded.flatMap((l) =>
  l.exports.flatMap(([name, value]): readonly Handle[] => {
    const found = registered(value);
    if (found !== undefined) return [{ file: l.file, name, claim: found }];
    return isPlainObject(value)
      ? Object.entries(value).flatMap(([member, held]): readonly Handle[] => {
          const c = registered(held);
          return c === undefined ? [] : [{ file: l.file, name, member, claim: c }];
        })
      : [];
  }),
);
const failures = loaded.flatMap((l) => (l.failure === undefined ? [] : [l.failure]));

const canonical = (p: string): string => (existsSync(p) ? realpathSync(p) : p);
const fileByRealPath = new Map(files.map((f) => [canonical(f), f] as const));
const ownerOf = (c: Claim): string | undefined =>
  claimSites(c)
    .map((site) => fileByRealPath.get(canonical(site.startsWith("file:") ? fileURLToPath(site) : site)))
    .find((f) => f !== undefined);
const owners = files.map((file) => ({ file, ids: claims.filter((c) => ownerOf(c) === file).map((c) => c.id) }));

process.stdout.write(JSON.stringify({ claims, handles, owners, failures }));
