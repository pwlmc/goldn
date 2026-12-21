import { describe, expect, it } from "vitest";
import type { Claim } from "@goldn/core";
import { analyze } from "../src/runner.ts";
import { decl, failed, fakeAdapter, fixtureRoot, passed } from "./helpers.ts";

const root = fixtureRoot("failing");
const broken = decl("fixture.broken-feature", "broken");

type Outcome = Awaited<ReturnType<ReturnType<typeof analyze>["run"]>>;
const statusOf = (r: Outcome, id: string) =>
  r.match(() => undefined, (rep) => rep.claims.find((c) => c.claim.id === id)?.status);

describe("analyze pipeline", () => {
  it("declared test without results is declared", async () => {
    const r = await analyze({ root, selection: {}, adapters: [fakeAdapter({ declarations: [broken] })], results: [] }).run();
    expect(statusOf(r, "fixture.broken-feature")).toBe("declared");
  });

  it("applies results to declarations", async () => {
    const adapters = [fakeAdapter({ declarations: [broken] })];
    expect(statusOf(await analyze({ root, selection: {}, adapters, results: [passed(broken)] }).run(), "fixture.broken-feature")).toBe("passed");
    expect(statusOf(await analyze({ root, selection: {}, adapters, results: [failed(broken)] }).run(), "fixture.broken-feature")).toBe("failed");
  });

  it("adapter discovery failure becomes a diagnostic; claim stays uncovered", async () => {
    const adapters = [fakeAdapter({ declarations: [], discoverFails: true })];
    const r = await analyze({ root, selection: {}, adapters, results: [] }).run();
    expect(statusOf(r, "fixture.broken-feature")).toBe("uncovered");
    expect(r.match(() => [], (rep) => rep.diagnostics)).toEqual([
      expect.objectContaining({ code: "adapter-failure", severity: "error" }),
    ]);
  });

  it("unknown claim in selection is Left", async () => {
    const adapters = [fakeAdapter({ declarations: [broken] })];
    const r = await analyze({ root, selection: { claimIds: ["no.such-claim"] }, adapters, results: [] }).run();
    expect(r.match((e) => e, () => "")).toContain("no.such-claim");
  });

  it("reports only selected claims", async () => {
    const adapters = [fakeAdapter({ declarations: [] })];
    const r = await analyze({ root: fixtureRoot("same-name"), selection: { claimIds: ["samename.a"] }, adapters, results: [] }).run();
    expect(r.match(() => [], (rep) => rep.claims.map((c) => c.claim.id))).toEqual(["samename.a"]);
  });

  it("drops declarations of unknown claims with a diagnostic", async () => {
    const adapters = [fakeAdapter({ declarations: [decl("ghost.claim", "g")] })];
    const r = await analyze({ root, selection: {}, adapters, results: [] }).run();
    expect(r.match(() => [], (rep) => rep.diagnostics.map((d) => d.code))).toContain("unknown-claim");
  });

  it("appends extra diagnostics to the report", async () => {
    const r = await analyze({
      root,
      selection: {},
      adapters: [],
      results: [],
      diagnostics: [{ severity: "error", code: "invalid-results", message: "bad" }],
    }).run();
    expect(r.match(() => [], (rep) => rep.diagnostics.map((d) => d.code))).toEqual(["invalid-results"]);
  });

  it("passes file#export -> claim handles to adapters", async () => {
    const seen: ReadonlyMap<string, Claim>[] = [];
    await analyze({ root, selection: {}, adapters: [fakeAdapter({ declarations: [], onDiscover: (h) => seen.push(h) })], results: [] }).run();
    expect(seen).toHaveLength(1);
    expect(Object.fromEntries(seen[0] ?? [])).toEqual({
      "failing.claim.ts#brokenFeature": { id: "fixture.broken-feature", description: "The broken feature works" },
    });
  });

  it("discovers the same claims on repeated runs in one process", async () => {
    const ids = async (): Promise<readonly string[]> =>
      (await analyze({ root, selection: {}, adapters: [], results: [] }).run()).match(
        () => [],
        (rep) => rep.claims.map((c) => c.claim.id).sort(),
      );
    const first = await ids();
    expect(first).toEqual(["fixture.broken-feature"]);
    expect(await ids()).toEqual(first);
  });

  it("a claims file that throws yields load-failure while other files still load", async () => {
    const r = await analyze({ root: fixtureRoot("load-failure"), selection: {}, adapters: [], results: [] }).run();
    const rep = r.match(() => undefined, (x) => x);
    expect(rep?.claims.map((c) => c.claim.id)).toEqual(["loadfailure.survivor"]);
    expect(rep?.diagnostics).toEqual([
      expect.objectContaining({ code: "load-failure", severity: "error", file: "bad.claim.ts" }),
    ]);
  });

  it("concurrent runs on different roots do not mix claims", async () => {
    const ids = async (name: string): Promise<readonly string[]> =>
      (await analyze({ root: fixtureRoot(name), selection: {}, adapters: [], results: [] }).run()).match(
        () => [],
        (rep) => rep.claims.map((c) => c.claim.id).sort(),
      );
    const [a, b] = await Promise.all([ids("failing"), ids("same-name")]);
    expect(a).toEqual(["fixture.broken-feature"]);
    expect(b).toEqual(["samename.a", "samename.b"]);
  });
});
