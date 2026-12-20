import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { serializeResults } from "@goldn/core";
import type { ExecutionResult } from "@goldn/core";

export type CaseLike = {
  readonly fullName: string;
  readonly module: { readonly moduleId: string };
  result(): { readonly state: string; readonly errors?: ReadonlyArray<{ readonly message?: string }> };
  diagnostic(): { readonly duration: number } | undefined;
  meta(): { readonly goldn?: { readonly claims?: unknown } };
};
type Mod = { readonly children: { allTests(): Iterable<CaseLike> } };
type ReporterOptions = { readonly outputFile?: string };

export const testResultOf =
  (root: string) =>
  (t: CaseLike): ExecutionResult => {
    const r = t.result();
    const state = r.state === "passed" ? "passed" : r.state === "failed" ? "failed" : "skipped";
    const error = r.errors?.[0]?.message;
    const claims = t.meta().goldn?.claims;
    return {
      testId: `${relative(root, t.module.moduleId).split(sep).join("/")}::${t.fullName}`,
      framework: "vitest",
      state,
      durationMs: t.diagnostic()?.duration ?? 0,
      ...(state === "failed" && error !== undefined ? { error } : {}),
      ...(Array.isArray(claims) ? { claimIds: claims as readonly string[] } : {}),
    };
  };

export const outputPathOf = (root: string, pid: number, outputFile?: string): string =>
  outputFile === undefined || outputFile === ""
    ? join(root, "goldn-results", `vitest-${pid}.json`)
    : isAbsolute(outputFile)
      ? outputFile
      : resolve(root, outputFile);

/**
 * Vitest custom reporter: writes every test's normalized result to a results file.
 * Constructible with `new` (plain function returning the reporter object).
 */
export default function GoldnReporter(options?: ReporterOptions) {
  // eslint-disable-next-line no-restricted-syntax
  const state = { root: process.cwd() };
  return {
    onInit(vitest: { readonly config: { readonly root: string } }): void {
      state.root = vitest.config.root;
    },
    onTestRunEnd(modules: ReadonlyArray<Mod>): void {
      const results = modules.flatMap((m) => [...m.children.allTests()]).map(testResultOf(state.root));
      const out = outputPathOf(state.root, process.pid, options?.outputFile);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, serializeResults(results));
    },
  };
}
