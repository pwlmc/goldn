import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/args.ts";

const ok = (argv: string[]) => parseArgs(argv).match(() => undefined, (c) => c);
const err = (argv: string[]) => parseArgs(argv).match((e) => e, () => undefined);

describe("parseArgs", () => {
  it("parses help", () => {
    expect(ok(["--help"])).toEqual({ kind: "help" });
    expect(ok([])).toEqual({ kind: "help" });
  });

  it("coverage defaults to all claims", () => {
    expect(ok(["coverage"])).toEqual({ kind: "coverage", claims: [] });
  });

  it("coverage accepts repeatable --claim and --cwd", () => {
    expect(ok(["coverage", "--claim", "a.b", "--claim", "c.d", "--cwd", "/p"])).toEqual({
      kind: "coverage",
      claims: ["a.b", "c.d"],
      cwd: "/p",
    });
  });

  it("report defaults to no paths", () => {
    expect(ok(["evidence"])).toEqual({ kind: "evidence", paths: [], claims: [] });
  });

  it("report collects positional paths interleaved with flags", () => {
    expect(ok(["evidence", "a.json", "--claim", "x.y", "dir", "--cwd", "/p", "--claim", "z.w"])).toEqual({
      kind: "evidence",
      paths: ["a.json", "dir"],
      claims: ["x.y", "z.w"],
      cwd: "/p",
    });
  });

  it.each([
    [["coverage", "--bogus"], "unknown option"],
    [["evidence", "--bogus"], "unknown option"],
    [["coverage", "--all"], "unknown option"],
    [["coverage", "--changed"], "unknown option"],
    [["coverage", "stray"], "unexpected argument"],
    [["coverage", "--claim"], "requires a value"],
    [["evidence", "--claim", "--cwd"], "requires a value"],
    [["evidence", "--cwd"], "requires a value"],
    [["test"], "unknown command"],
    [["test", "--all"], "unknown command"],
    [["nope"], "unknown command"],
  ])("rejects %j", (argv, fragment) => {
    expect(err(argv)).toContain(fragment);
  });
});
