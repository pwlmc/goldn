import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { TaskEither } from "ok-fp";
import { mergeResults, parseResults } from "@goldn/core";
import type { Diagnostic, ExecutionResult } from "@goldn/core";

export const DEFAULT_RESULTS_DIR = "goldn-results";

export type LoadedResults = {
  readonly results: readonly ExecutionResult[];
  readonly diagnostics: readonly Diagnostic[];
};

type Expanded = { readonly files: readonly string[]; readonly diagnostics: readonly Diagnostic[] };

const invalid = (message: string, file?: string): Diagnostic => ({
  severity: "error",
  code: "invalid-results",
  message,
  ...(file === undefined ? {} : { file }),
});

const jsonFilesIn = async (dir: string): Promise<readonly string[]> => {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .map(async (e): Promise<readonly string[]> =>
        e.isDirectory() ? jsonFilesIn(join(dir, e.name)) : e.isFile() && e.name.endsWith(".json") ? [join(dir, e.name)] : [],
      ),
  );
  return nested.flat();
};

const expandOne = async (root: string, path: string): Promise<Expanded> => {
  const abs = resolve(root, path);
  const info = await stat(abs).catch(() => undefined);
  return info === undefined
    ? { files: [], diagnostics: [invalid(`results path not found: ${path}`, path)] }
    : info.isDirectory()
      ? { files: await jsonFilesIn(abs), diagnostics: [] }
      : { files: [abs], diagnostics: [] };
};

const readOne = async (root: string, file: string): Promise<LoadedResults> => {
  const shown = relative(root, file);
  const text = await readFile(file, "utf8").catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
  return typeof text !== "string"
    ? { results: [], diagnostics: [invalid(`cannot read results file: ${text.message}`, shown)] }
    : parseResults(text).match<LoadedResults>(
        (message) => ({ results: [], diagnostics: [invalid(message, shown)] }),
        (results) => ({ results, diagnostics: [] }),
      );
};

const load = async (root: string, paths: readonly string[]): Promise<LoadedResults> => {
  const targets = paths.length === 0 ? [DEFAULT_RESULTS_DIR] : paths;
  const expanded = await Promise.all(targets.map((p) => expandOne(root, p)));
  const files = [...new Set(expanded.flatMap((e) => e.files))];
  const loaded = await Promise.all(files.map((f) => readOne(root, f)));
  const noFiles = files.length === 0 && expanded.every((e) => e.diagnostics.length === 0);
  return {
    results: mergeResults(loaded.flatMap((l) => l.results)),
    diagnostics: [
      ...expanded.flatMap((e) => e.diagnostics),
      ...(noFiles ? [invalid(`no results files found in ${targets.join(", ")}`)] : []),
      ...loaded.flatMap((l) => l.diagnostics),
    ],
  };
};

/**
 * Reads and merges results files. `paths` are files or directories (scanned recursively for `*.json`),
 * relative to `root`; none means `goldn-results`. Bad files become `invalid-results` diagnostics; the rest are used.
 */
export const loadResults = (root: string, paths: readonly string[]): TaskEither<string, LoadedResults> =>
  TaskEither.fromPromise(
    () => load(root, paths),
    (e) => `reading results failed: ${e instanceof Error ? e.message : String(e)}`,
  );
