import { execFile } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Either, TaskEither, left, right, taskRight } from "ok-fp";
import { handleKey } from "@goldn/core";
import type { Claim, ClaimId, Diagnostic } from "@goldn/core";

export type ClaimDiscovery = {
  readonly claims: readonly Claim[];
  readonly handles: ReadonlyMap<string, Claim>;
  /** Claims file (posix path relative to the root) that registered each claim id; the first one wins. */
  readonly claimFiles: ReadonlyMap<ClaimId, string>;
  readonly diagnostics: readonly Diagnostic[];
};

type WorkerOutput = {
  readonly claims: readonly Claim[];
  readonly handles: readonly { readonly file: string; readonly name: string; readonly member?: string; readonly claim: Claim }[];
  readonly owners: readonly { readonly file: string; readonly ids: readonly ClaimId[] }[];
  readonly failures: readonly { readonly file: string; readonly message: string }[];
};

const EXCLUDED: ReadonlySet<string> = new Set(["node_modules", "dist", ".git"]);
const CLAIMS_FILE = /\.claim\.(ts|mts|js|mjs)$/;
// Running from source (`.ts`) or from the bundled `dist/` (`.js`): the worker sits next to this module either way.
const WORKER = fileURLToPath(
  new URL(import.meta.url.endsWith(".ts") ? "./claims-worker.ts" : "./claims-worker.js", import.meta.url),
);

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const isClaimsPath = (rel: string): boolean =>
  CLAIMS_FILE.test(rel) && !rel.split(sep).some((seg) => EXCLUDED.has(seg));

const findClaimFiles = (root: string): TaskEither<string, readonly string[]> =>
  TaskEither.fromPromise<readonly string[], string>(
    () => readdir(root, { recursive: true }),
    (e) => `cannot scan ${root}: ${errMsg(e)}`,
  ).map<readonly string[]>((entries) => entries.filter(isClaimsPath).sort().map((rel) => join(root, rel)));

const runWorker = (files: readonly string[]): TaskEither<string, string> =>
  TaskEither.fromPromise<string, string>(
    () =>
      new Promise<string>((resolve, reject) => {
        execFile(
          process.execPath,
          [WORKER, ...files],
          { maxBuffer: 256 * 1024 * 1024 },
          (err, stdout, stderr) =>
            err === null ? resolve(stdout) : reject(new Error(stderr.trim() === "" ? err.message : stderr.trim())),
        );
      }),
    (e) => `claims worker failed: ${errMsg(e)}`,
  );

const parseOutput = (stdout: string): Either<string, WorkerOutput> => {
  try {
    const v = JSON.parse(stdout) as Partial<WorkerOutput> | null;
    return v !== null && Array.isArray(v.claims) && Array.isArray(v.failures) && Array.isArray(v.handles) && Array.isArray(v.owners)
      ? right<WorkerOutput, string>(v as WorkerOutput)
      : left<string, WorkerOutput>("claims worker returned an unexpected document");
  } catch (e) {
    return left<string, WorkerOutput>(`claims worker output is not JSON: ${errMsg(e)}`);
  }
};

const posixRel = (root: string, file: string): string => relative(root, file).split(sep).join("/");

const toDiscovery = (root: string, out: WorkerOutput): ClaimDiscovery => ({
  claims: out.claims,
  handles: new Map(out.handles.map((h): readonly [string, Claim] => [handleKey(posixRel(root, h.file), h.name, h.member), h.claim])),
  // `new Map` keeps the last entry for a key, so reverse to make the first registration win (as the registry does).
  claimFiles: new Map(
    out.owners
      .flatMap((o) => o.ids.map((id): readonly [ClaimId, string] => [id, posixRel(root, o.file)]))
      .reverse(),
  ),
  diagnostics: out.failures.map(
    (f): Diagnostic => ({
      severity: "error",
      code: "load-failure",
      message: `failed to load claims: ${f.message}`,
      file: posixRel(root, f.file),
    }),
  ),
});

export const discoverClaims = (root: string): TaskEither<string, ClaimDiscovery> =>
  findClaimFiles(root).flatMap((files) =>
    files.length === 0
      ? taskRight<ClaimDiscovery, string>({ claims: [], handles: new Map(), claimFiles: new Map(), diagnostics: [] })
      : runWorker(files)
          .flatMap((stdout) => TaskEither.fromEither(parseOutput(stdout)))
          .map((out): ClaimDiscovery => toDiscovery(root, out)),
  );
