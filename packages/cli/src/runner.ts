import { TaskEither, taskRight } from "ok-fp";
import {
  buildRegistry,
  buildReport,
  resolveDeclarations,
  selectClaims,
} from "@goldn/core";
import type {
  Adapter,
  AdapterDiscovery,
  Diagnostic,
  ExecutionResult,
  Report,
  Selection,
} from "@goldn/core";
import type { Claim } from "@goldn/core";
import { discoverClaims } from "./discover-claims.ts";

export type AnalyzeInput = {
  readonly root: string;
  readonly selection: Selection;
  readonly adapters: readonly Adapter[];
  /** Already merged (one per test id); empty for static analysis. */
  readonly results: readonly ExecutionResult[];
  /** Extra diagnostics (e.g. from reading results files). */
  readonly diagnostics?: readonly Diagnostic[];
};

const adapterFailure = (adapter: Adapter, message: string): Diagnostic => ({
  severity: "error",
  code: "adapter-failure",
  message: `adapter "${adapter.name}" discovery failed: ${message}`,
});

const discoverWith = (root: string, handles: ReadonlyMap<string, Claim>) => (adapter: Adapter): TaskEither<string, AdapterDiscovery> =>
  adapter
    .discover(root, handles)
    .orElse((message) =>
      taskRight<AdapterDiscovery, string>({
        declarations: [],
        diagnostics: [adapterFailure(adapter, message)],
      }),
    );

export const analyze = (input: AnalyzeInput): TaskEither<string, Report> =>
  discoverClaims(input.root).flatMap((found) => {
    const { registry, diagnostics: registryDiagnostics } = buildRegistry(found.claims);
    return TaskEither.all(input.adapters.map(discoverWith(input.root, found.handles))).flatMap((discoveries) => {
      const resolved = resolveDeclarations(
        registry,
        discoveries.flatMap((d) => d.declarations),
      );
      return TaskEither.fromEither(selectClaims(registry, input.selection)).map((claims) =>
        buildReport({
          claims,
          declarations: resolved.declarations,
          results: input.results,
          claimFiles: found.claimFiles,
          diagnostics: [
            ...found.diagnostics,
            ...registryDiagnostics,
            ...discoveries.flatMap((d) => d.diagnostics),
            ...resolved.diagnostics,
            ...(input.diagnostics ?? []),
          ],
        }),
      );
    });
  });
