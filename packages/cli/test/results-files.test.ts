import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { serializeResults } from "@goldn/core";
import type { ExecutionResult } from "@goldn/core";
import { loadResults } from "../src/results-files.ts";

const res = (testId: string, state: ExecutionResult["state"]): ExecutionResult => ({
  testId,
  framework: "vitest",
  state,
  durationMs: 1,
});

const dir = { current: "" };
beforeEach(() => {
  dir.current = mkdtempSync(join(tmpdir(), "goldn-results-"));
});
afterEach(() => rmSync(dir.current, { recursive: true, force: true }));

const write = (rel: string, text: string): void => {
  const file = join(dir.current, rel);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, text);
};

const load = async (paths: readonly string[]) =>
  (await loadResults(dir.current, paths).run()).match(
    (e) => {
      throw new Error(e);
    },
    (x) => x,
  );

describe("loadResults", () => {
  it("merges files from several processes in the default directory, recursively", async () => {
    write("goldn-results/vitest-1.json", serializeResults([res("a::x", "passed"), res("a::y", "failed")]));
    write("goldn-results/shard/vitest-2.json", serializeResults([res("a::y", "passed"), res("b::z", "skipped")]));
    write("goldn-results/notes.txt", "ignored");
    const { results, diagnostics } = await load([]);
    expect(diagnostics).toEqual([]);
    expect(results.map((r) => [r.testId, r.state]).toSorted()).toEqual([
      ["a::x", "passed"],
      ["a::y", "failed"],
      ["b::z", "skipped"],
    ]);
  });

  it("accepts explicit files and directories", async () => {
    write("one.json", serializeResults([res("a::x", "passed")]));
    write("d/two.json", serializeResults([res("b::y", "passed")]));
    const { results } = await load(["one.json", "d"]);
    expect(results.map((r) => r.testId)).toEqual(["a::x", "b::y"]);
  });

  it("a bad file yields an invalid-results diagnostic while other files are used", async () => {
    write("r/good.json", serializeResults([res("a::x", "passed")]));
    write("r/bad.json", "{not json");
    const { results, diagnostics } = await load(["r"]);
    expect(results.map((r) => r.testId)).toEqual(["a::x"]);
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: "invalid-results", severity: "error", file: join("r", "bad.json") }),
    ]);
  });

  it("missing default directory is an invalid-results diagnostic", async () => {
    const { results, diagnostics } = await load([]);
    expect(results).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-results"]);
  });

  it("empty directory reports no results found", async () => {
    mkdirSync(join(dir.current, "empty"));
    const { diagnostics } = await load(["empty"]);
    expect(diagnostics).toEqual([expect.objectContaining({ code: "invalid-results", message: expect.stringContaining("no results files") })]);
  });

  it("a missing explicit path is a diagnostic naming the path", async () => {
    write("ok.json", serializeResults([res("a::x", "passed")]));
    const { results, diagnostics } = await load(["ok.json", "nope.json"]);
    expect(results).toHaveLength(1);
    expect(diagnostics).toEqual([expect.objectContaining({ code: "invalid-results", file: "nope.json" })]);
  });
});
