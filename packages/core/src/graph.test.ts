import { describe, expect, it } from "vitest";
import { buildRegistry } from "./registry.ts";
import { resolveDeclarations, selectClaims, testsFor } from "./graph.ts";
import { claim, decl } from "./fixtures.ts";
import type { Claim } from "./spec/index.ts";

const set: readonly Claim[] = [
  { id: "a.u", description: "d" },
  { id: "a.c", description: "d" },
  { id: "b.u", description: "d" },
];
const { registry } = buildRegistry(set);

describe("resolveDeclarations", () => {
  it("drops unknown claims and dedupes identical pairs", () => {
    const r = resolveDeclarations(registry, [
      decl("a.u", "t1"),
      decl("nope", "t1"),
      decl("a.u", "t1"),
      decl("a.c", "t1"),
    ]);
    expect(r.declarations.map((d) => `${d.claimId}|${d.testId}`)).toEqual(["a.u|t1", "a.c|t1"]);
    expect(r.diagnostics.map((d) => d.code)).toEqual(["unknown-claim", "duplicate-reference"]);
  });
});

describe("selectClaims", () => {
  const ids = (s: Parameters<typeof selectClaims>[1]) =>
    selectClaims(registry, s).match<string | readonly string[]>((e) => `L:${e}`, (cs) => cs.map((c) => c.id));
  it("selects all when empty", () => expect(ids({})).toEqual(["a.u", "a.c", "b.u"]));
  it("by claim id, in registry order", () => expect(ids({ claimIds: ["b.u", "a.u"] })).toEqual(["a.u", "b.u"]));
  it("Left on unknown id", () => expect(String(ids({ claimIds: ["zzz"] }))).toMatch(/^L:.*zzz/));
});

describe("testsFor", () => {
  it("dedupes tests shared by claims and filters others", () => {
    const ds = [decl("a.u", "t1"), decl("a.c", "t1"), decl("a.c", "t2"), decl("b.u", "t3")];
    expect(testsFor(ds, [claim("a.u"), claim("a.c")]).map((d) => d.testId)).toEqual(["t1", "t2"]);
  });
});
