import { registeredClaims } from "@goldn/core";
import type { Claim } from "@goldn/core";
import { pathToFileURL } from "node:url";

type Failure = { readonly file: string; readonly message: string };
type Loaded = { readonly file: string; readonly exports: readonly (readonly [string, unknown])[]; readonly failure?: Failure };

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const load = (file: string): Promise<Loaded> =>
  (import(pathToFileURL(file).href) as Promise<Readonly<Record<string, unknown>>>).then(
    (mod): Loaded => ({ file, exports: Object.entries(mod) }),
    (e: unknown): Loaded => ({ file, exports: [], failure: { file, message: errMsg(e) } }),
  );

const files = process.argv.slice(2);
const loaded: Loaded[] = [];
for (const f of files) loaded.push(await load(f));

const claims: readonly Claim[] = registeredClaims();
const handles = loaded.flatMap((l) =>
  l.exports.flatMap(([name, value]): readonly { readonly file: string; readonly name: string; readonly claim: Claim }[] => {
    const found = claims.find((c) => c === value);
    return found === undefined ? [] : [{ file: l.file, name, claim: found }];
  }),
);
const failures = loaded.flatMap((l) => (l.failure === undefined ? [] : [l.failure]));

process.stdout.write(JSON.stringify({ claims, handles, failures }));
