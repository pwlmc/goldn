import { resolve } from "node:path";
import { TaskEither, taskRight } from "ok-fp";
import { vitestAdapter } from "@goldn/vitest";
import type { Adapter, Report, Selection } from "@goldn/core";
import { helpText, parseArgs } from "./args.ts";
import type { CoverageCommand, EvidenceCommand } from "./args.ts";
import { formatCoverage, formatHuman } from "./format.ts";
import { loadResults } from "./results-files.ts";
import type { LoadedResults } from "./results-files.ts";
import { analyze } from "./runner.ts";

export type Io = {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly cwd: () => string;
  readonly adapters: readonly Adapter[];
  readonly color?: boolean;
  /** Clock in epoch milliseconds; defaults to `Date.now`. */
  readonly now?: () => number;
};

const defaultIo: Io = {
  stdout: (t) => process.stdout.write(t),
  stderr: (t) => process.stderr.write(t),
  cwd: () => process.cwd(),
  adapters: [vitestAdapter],
  color: process.stdout.isTTY === true && process.env.NO_COLOR === undefined,
};

const toSelection = (cmd: CoverageCommand | EvidenceCommand): Selection => ({
  ...(cmd.claims.length > 0 ? { claimIds: cmd.claims } : {}),
});

const hasError = (report: Report): boolean => report.diagnostics.some((d) => d.severity === "error");

const exitCode = (cmd: CoverageCommand | EvidenceCommand, report: Report): number =>
  report.summary.uncovered > 0 || hasError(report) || (cmd.kind === "evidence" && report.summary.failed > 0) ? 1 : 0;

const execute = (cmd: CoverageCommand | EvidenceCommand, io: Io): TaskEither<string, number> => {
  const now = io.now ?? Date.now;
  const startedAt = now();
  const root = resolve(io.cwd(), cmd.cwd ?? ".");
  const loaded: TaskEither<string, LoadedResults> =
    cmd.kind === "evidence" ? loadResults(root, cmd.paths) : taskRight<LoadedResults, string>({ results: [], diagnostics: [] });
  return loaded
    .flatMap((l) =>
      analyze({ root, selection: toSelection(cmd), adapters: io.adapters, results: l.results, diagnostics: l.diagnostics }),
    )
    .flatMap((report) =>
      TaskEither.fromPromise(
        async () => {
          const options = { color: io.color ?? false, verbose: cmd.verbose, startedAt, durationMs: now() - startedAt };
          io.stdout(`${cmd.kind === "coverage" ? formatCoverage(report, options) : formatHuman(report, options)}\n`);
          return exitCode(cmd, report);
        },
        (e) => `output failed: ${e instanceof Error ? e.message : String(e)}`,
      ),
    );
};

export const main = async (argv: readonly string[], io: Io = defaultIo): Promise<number> =>
  parseArgs(argv).match(
    async (message) => {
      io.stderr(`goldn: ${message}\n\n${await helpText()}\n`);
      return 2;
    },
    async (cmd) => {
      if (cmd.kind === "help") {
        io.stdout(`${await helpText(cmd.command)}\n`);
        return 0;
      }
      const result = await execute(cmd, io).run();
      return result.match(
        (message) => {
          io.stderr(`goldn: ${message}\n`);
          return 1;
        },
        (code) => code,
      );
    },
  );
