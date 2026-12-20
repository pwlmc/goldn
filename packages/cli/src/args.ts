import { Either, left, right } from "ok-fp";

export type CoverageCommand = {
  readonly kind: "coverage";
  readonly claims: readonly string[];
  readonly cwd?: string;
};

export type EvidenceCommand = {
  readonly kind: "evidence";
  readonly paths: readonly string[];
  readonly claims: readonly string[];
  readonly cwd?: string;
};

export type Command = { readonly kind: "help" } | CoverageCommand | EvidenceCommand;

export const USAGE = [
  "Usage:",
  "  goldn coverage [--claim <id>]... [--cwd <dir>]",
  "  goldn evidence [paths...] [--claim <id>]... [--cwd <dir>]",
  "  goldn --help",
  "",
  "coverage  static analysis of claims vs `satisfies` declarations; no tests are run, no results are read.",
  "evidence  merges results files (or directories, scanned recursively for *.json; default: goldn-results)",
  "          written by the test reporters and prints the claim report.",
].join("\n");

type Flags = CoverageCommand | EvidenceCommand;
type Step = { readonly cmd: Flags; readonly consumed: number };

const step = (cmd: Flags, arg: string, value: string | undefined): Either<string, Step> => {
  const val = (apply: (v: string) => Flags): Either<string, Step> =>
    value === undefined || value.startsWith("--")
      ? left<string, Step>(`${arg} requires a value`)
      : right<Step, string>({ cmd: apply(value), consumed: 2 });
  switch (arg) {
    case "--claim":
      return val((v) => ({ ...cmd, claims: [...cmd.claims, v] }));
    case "--cwd":
      return val((v) => ({ ...cmd, cwd: v }));
    default:
      return arg.startsWith("-")
        ? left<string, Step>(`unknown option "${arg}"`)
        : cmd.kind === "evidence"
          ? right<Step, string>({ cmd: { ...cmd, paths: [...cmd.paths, arg] }, consumed: 1 })
          : left<string, Step>(`unexpected argument "${arg}"`);
  }
};

const parseFlags = (cmd: Flags, rest: readonly string[]): Either<string, Flags> => {
  const [arg, ...tail] = rest;
  return arg === undefined
    ? right<Flags, string>(cmd)
    : step(cmd, arg, tail[0]).flatMap(({ cmd: next, consumed }) => parseFlags(next, rest.slice(consumed)));
};

export const parseArgs = (argv: readonly string[]): Either<string, Command> => {
  const [first, ...rest] = argv;
  return first === undefined || first === "--help" || first === "-h"
    ? right<Command, string>({ kind: "help" })
    : first === "coverage"
      ? parseFlags({ kind: "coverage", claims: [] }, rest).map<Command>((c) => c)
      : first === "evidence"
        ? parseFlags({ kind: "evidence", paths: [], claims: [] }, rest).map<Command>((c) => c)
        : left<string, Command>(`unknown command "${first}"`);
};
