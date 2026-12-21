import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serializeResults } from "@goldn/core";
import type { ExecutionResult } from "@goldn/core";
import { main } from "../src/main.ts";
import type { Io } from "../src/main.ts";
import { decl, failed, fakeAdapter, fixtureRoot, passed } from "./helpers.ts";
import type { FakeOptions } from "./helpers.ts";

const broken = decl("fixture.broken-feature", "broken");

const harness = (o: FakeOptions, cwd = fixtureRoot("failing")) => {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = {
    stdout: (t) => void out.push(t),
    stderr: (t) => void err.push(t),
    cwd: () => cwd,
    adapters: [fakeAdapter(o)],
  };
  return { io, out, err };
};

const tmp = { dir: "" };
beforeEach(() => {
  tmp.dir = mkdtempSync(join(tmpdir(), "goldn-main-"));
});
afterEach(() => rmSync(tmp.dir, { recursive: true, force: true }));

const writeResults = (name: string, results: readonly ExecutionResult[]): string => {
  const file = join(tmp.dir, name);
  mkdirSync(tmp.dir, { recursive: true });
  writeFileSync(file, serializeResults(results));
  return file;
};

describe("main: evidence", () => {
  it("0 when everything passed", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["evidence", writeResults("r.json", [passed(broken)])], h.io)).toBe(0);
    expect(h.out.join("")).toContain("goldn evidence");
    expect(h.out.join("")).toContain("Claim Files  1 passed (1)");
  });

  it("1 when a claim failed", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["evidence", writeResults("r.json", [failed(broken)])], h.io)).toBe(1);
  });

  it("1 when a claim is uncovered", async () => {
    const h = harness({ declarations: [] });
    expect(await main(["evidence", writeResults("r.json", [])], h.io)).toBe(1);
    expect(h.out.join("")).toContain("uncovered");
  });

  it("0 when declared but not run, if results exist", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["evidence", writeResults("r.json", [])], h.io)).toBe(0);
    expect(h.out.join("")).toContain("1 declared");
  });

  it("1 with an invalid-results diagnostic when no results exist, still printing the report", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["evidence", "--cwd", fixtureRoot("failing")], h.io)).toBe(1);
    expect(h.out.join("")).toContain("invalid-results");
    expect(h.out.join("")).toContain("1 declared");
  });

  it("1 when a results file is malformed", async () => {
    const h = harness({ declarations: [broken] });
    const bad = join(tmp.dir, "bad.json");
    writeFileSync(bad, "{}");
    expect(await main(["evidence", writeResults("r.json", [passed(broken)]), bad], h.io)).toBe(1);
    expect(h.out.join("")).toContain("bad.json");
  });

  it("1 on error diagnostics even without failures", async () => {
    const h = harness({ declarations: [broken], discoverFails: true });
    expect(await main(["evidence", writeResults("r.json", [])], h.io)).toBe(1);
  });

  it("1 when --claim names an unknown claim", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["evidence", writeResults("r.json", []), "--claim", "no.such"], h.io)).toBe(1);
    expect(h.err.join("")).toContain("no.such");
  });

  it("resolves paths relative to --cwd", async () => {
    const h = harness({ declarations: [broken] }, "/nonexistent");
    writeResults("r.json", [passed(broken)]);
    expect(await main(["evidence", "r.json", "--cwd", tmp.dir], h.io)).toBe(1);
  });
});

describe("main: coverage", () => {
  it("0 when every claim is declared, titled as static analysis", async () => {
    const h = harness({ declarations: [broken] });
    expect(await main(["coverage"], h.io)).toBe(0);
    const out = h.out.join("");
    expect(out).toContain("goldn coverage (static analysis: no tests were run)");
    expect(out).toContain("Claim Files  1 covered (1)");
    expect(out).not.toContain("[not run]");
  });

  it("expands covered claims only with --verbose", async () => {
    const quiet = harness({ declarations: [broken] });
    await main(["coverage"], quiet.io);
    expect(quiet.out.join("")).not.toContain("✔ covered");
    const verbose = harness({ declarations: [broken] });
    await main(["coverage", "--verbose"], verbose.io);
    expect(verbose.out.join("")).toContain("✔ covered");
  });

  it("prints the start time and how long the run took, read from the clock", async () => {
    const start = new Date(2026, 11, 21, 15, 26, 30).getTime(); // local time, so the clock reads the same in any zone
    const ticks = [start, start + 554];
    const h = harness({ declarations: [broken] });
    await main(["coverage"], { ...h.io, now: () => ticks.shift() ?? 0 });
    const out = h.out.join("");
    expect(out).toContain("Start at  15:26:30");
    expect(out).toContain("Duration  554ms");
  });

  it("1 when a claim is uncovered", async () => {
    const h = harness({ declarations: [] });
    expect(await main(["coverage"], h.io)).toBe(1);
  });

  it("1 on error diagnostics", async () => {
    const h = harness({ declarations: [broken], discoverFails: true });
    expect(await main(["coverage"], h.io)).toBe(1);
  });
});

describe("main: usage", () => {
  it("2 on usage errors, including the removed test command and flags", async () => {
    const h = harness({ declarations: [] });
    expect(await main(["coverage", "--bogus"], h.io)).toBe(2);
    expect(await main(["test"], h.io)).toBe(2);
    expect(await main(["coverage", "--all"], h.io)).toBe(2);
    expect(await main(["evidence", "--changed"], h.io)).toBe(2);
    expect(h.out).toEqual([]);
  });

  it("--help exits 0", async () => {
    const h = harness({ declarations: [] });
    expect(await main(["--help"], h.io)).toBe(0);
  });
});
