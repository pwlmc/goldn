import { Either } from "ok-fp";
import yargs from "yargs";
import type { Argv } from "yargs";

export type CoverageCommand = {
  readonly kind: "coverage";
  readonly claims: readonly string[];
  readonly verbose: boolean;
  readonly cwd?: string;
};

export type EvidenceCommand = {
  readonly kind: "evidence";
  readonly paths: readonly string[];
  readonly claims: readonly string[];
  readonly verbose: boolean;
  readonly cwd?: string;
};

export type HelpCommand = { readonly kind: "help"; readonly command?: "coverage" | "evidence" };

export type Command = HelpCommand | CoverageCommand | EvidenceCommand;

const sharedOptions = <T>(y: Argv<T>) =>
  y
    .option("claim", {
      type: "string",
      array: true,
      nargs: 1, // one value per occurrence, so `--claim a dir` does not swallow positionals
      requiresArg: true,
      describe: "Restrict the report to this claim id (repeatable)",
    })
    .option("verbose", {
      type: "boolean",
      describe: "List every claim with its tests (default: only claims that need attention)",
    })
    .option("cwd", {
      type: "string",
      nargs: 1,
      requiresArg: true,
      describe: "Project root (default: current directory)",
    });

/** A fresh parser per call: yargs instances are stateful, and argv is bound at construction. */
const cliFor = (argv: readonly string[]): Argv =>
  yargs([...argv])
    .scriptName("goldn")
    .usage("Usage: $0 <command> [options]")
    .parserConfiguration({ "parse-numbers": false, "parse-positional-numbers": false })
    .wrap(100)
    .help(false)
    .version(false)
    .exitProcess(false)
    .fail((message, error) => {
      // Surface parse errors to `parseArgs` (which turns them into a `Left`) instead of printing and exiting.
      throw error ?? new Error(message);
    })
    .option("help", { alias: "h", type: "boolean", describe: "Show help" })
    .command(
      "coverage",
      "Static analysis of claims vs `satisfies` declarations; no tests are run, no results are read",
      (y) => sharedOptions(y),
    )
    .command(
      "evidence [paths..]",
      "Merge results files (or directories, scanned recursively for *.json; default: goldn-results) and print the claim report",
      (y) => sharedOptions(y).positional("paths", { type: "string", array: true, describe: "Results files or directories" }),
    )
    .strictCommands()
    .strict();

/** Top-level help, or the options of one command (`goldn coverage --help`). */
export const helpText = (command?: HelpCommand["command"]): Promise<string> =>
  cliFor(command === undefined ? [] : [command]).getHelp();

const strings = (v: unknown): readonly string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

/** A repeated `--cwd` reaches us as an array (yargs-parser accumulates duplicates); the last one wins. */
const cwdOf = (v: unknown): { readonly cwd?: string } => {
  const last = strings(Array.isArray(v) ? v : [v]).at(-1);
  return last === undefined ? {} : { cwd: last };
};

const toCommand = (parsed: Readonly<Record<string, unknown>>): Command => {
  const name: unknown = Array.isArray(parsed._) ? parsed._[0] : undefined;
  return parsed.help === true || name === undefined
    ? { kind: "help", ...(name === "coverage" || name === "evidence" ? { command: name } : {}) }
    : name === "coverage"
      ? { kind: "coverage", claims: strings(parsed.claim), verbose: parsed.verbose === true, ...cwdOf(parsed.cwd) }
      : // `strictCommands` rejects every other name before we get here.
        {
          kind: "evidence",
          paths: strings(parsed.paths),
          claims: strings(parsed.claim),
          verbose: parsed.verbose === true,
          ...cwdOf(parsed.cwd),
        };
};

export const parseArgs = (argv: readonly string[]): Either<string, Command> =>
  Either.tryCatch<string, Readonly<Record<string, unknown>>>(
    () => cliFor(argv).parseSync(),
    (e) => (e instanceof Error ? e.message : String(e)),
  ).map<Command>(toCommand);
