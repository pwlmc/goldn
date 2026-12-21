import { describe, expect, it } from "vitest";
import type { Claim } from "./spec/index.ts";
import { buildRegistry } from "./registry.ts";

const a: readonly Claim[] = [
  { id: "x.one", description: "one" },
  { id: "x.two", description: "two" },
];
const b: readonly Claim[] = [
  { id: "x.two", description: "dup" },
  { id: "y.three", description: "t" },
];

describe("buildRegistry", () => {
  it("indexes claims in order", () => {
    const { registry, diagnostics } = buildRegistry([...a, ...b]);
    expect(registry.claims.map((c) => c.id)).toEqual(["x.one", "x.two", "y.three"]);
    expect(registry.byId.get("x.two")?.description).toBe("two");
    expect(diagnostics.map((d) => d.code)).toEqual(["duplicate-claim"]);
    expect(diagnostics[0]?.severity).toBe("error");
    expect(diagnostics[0]?.claimId).toBe("x.two");
  });
  it("reports repeated definitions of one claim", () => {
    const { registry, diagnostics } = buildRegistry([...a, a[0]!]);
    expect(registry.claims).toHaveLength(2);
    expect(diagnostics.map((d) => d.code)).toEqual(["duplicate-claim"]);
  });
  it("excludes invalid claims with invalid-claim", () => {
    const bad: Claim = { id: "Bad Id", description: "d" };
    const { registry, diagnostics } = buildRegistry([bad, ...a]);
    expect(registry.claims.map((c) => c.id)).toEqual(["x.one", "x.two"]);
    expect(diagnostics.map((d) => d.code)).toEqual(["invalid-claim"]);
  });
});
