import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/args.ts";

const ok = (argv: string[]) => parseArgs(argv).match(() => undefined, (c) => c);
const err = (argv: string[]) => parseArgs(argv).match((e) => e, () => undefined);

describe("parseArgs", () => {
  it("parses help", () => {
    expect(ok(["--help"])).toEqual({ kind: "help" });
    expect(ok([])).toEqual({ kind: "help" });
  });

  it("coverage defaults to all claims, not verbose", () => {
    expect(ok(["coverage"])).toEqual({ kind: "coverage", claims: [], verbose: false });
  });

  it("coverage accepts repeatable --claim and --cwd", () => {
    expect(ok(["coverage", "--claim", "a.b", "--claim", "c.d", "--cwd", "/p"])).toEqual({
      kind: "coverage",
      claims: ["a.b", "c.d"],
      verbose: false,
      cwd: "/p",
    });
  });

  it("evidence defaults to no paths, not verbose", () => {
    expect(ok(["evidence"])).toEqual({ kind: "evidence", paths: [], claims: [], verbose: false });
  });

  it("--verbose turns on the full report for both commands, wherever it appears", () => {
    expect(ok(["coverage", "--verbose"])).toEqual({ kind: "coverage", claims: [], verbose: true });
    expect(ok(["evidence", "--verbose", "dir"])).toEqual({ kind: "evidence", paths: ["dir"], claims: [], verbose: true });
    expect(ok(["evidence", "dir", "--claim", "x.y", "--verbose"])).toEqual({
      kind: "evidence",
      paths: ["dir"],
      claims: ["x.y"],
      verbose: true,
    });
  });

  it("evidence collects positional paths interleaved with flags", () => {
    expect(ok(["evidence", "a.json", "--claim", "x.y", "dir", "--cwd", "/p", "--claim", "z.w"])).toEqual({
      kind: "evidence",
      paths: ["a.json", "dir"],
      claims: ["x.y", "z.w"],
      verbose: false,
      cwd: "/p",
    });
  });

  it("a repeated --cwd uses the last one, never the caller's cwd", () => {
    expect(ok(["coverage", "--cwd", "/a", "--cwd", "/b"])).toEqual({ kind: "coverage", claims: [], verbose: false, cwd: "/b" });
    expect(ok(["evidence", "--cwd", "/a", "x", "--cwd", "/b"])).toEqual({
      kind: "evidence",
      paths: ["x"],
      claims: [],
      verbose: false,
      cwd: "/b",
    });
  });

  it("keeps numeric-looking paths and claim ids as strings", () => {
    expect(ok(["evidence", "123", "--claim", "1.2"])).toEqual({
      kind: "evidence",
      paths: ["123"],
      claims: ["1.2"],
      verbose: false,
    });
  });

  it("-h is --help, scoped to the command it follows", () => {
    expect(ok(["-h"])).toEqual({ kind: "help" });
    expect(ok(["coverage", "-h"])).toEqual({ kind: "help", command: "coverage" });
    expect(ok(["evidence", "--help"])).toEqual({ kind: "help", command: "evidence" });
  });

  it.each([
    [["coverage", "--bogus"], "Unknown argument: bogus"],
    [["evidence", "--bogus"], "Unknown argument: bogus"],
    [["coverage", "--all"], "Unknown argument: all"],
    [["coverage", "--changed"], "Unknown argument: changed"],
    [["coverage", "stray"], "Unknown command: stray"],
    [["coverage", "--claim"], "Not enough arguments following: claim"],
    [["evidence", "--claim", "--cwd"], "Not enough arguments following"],
    [["evidence", "--cwd"], "Not enough arguments following: cwd"],
    [["test"], "Unknown command: test"],
    [["test", "--all"], "Unknown command: test"],
    [["nope"], "Unknown command: nope"],
  ])("rejects %j", (argv, fragment) => {
    expect(err(argv)).toContain(fragment);
  });
});
