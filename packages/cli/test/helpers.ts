import { fileURLToPath } from "node:url";
import { taskLeft, taskRight } from "ok-fp";
import type { Adapter, AdapterDiscovery, Claim, Declaration, ExecutionResult } from "@goldn/core";

export const fixtureRoot = (name: string): string =>
  fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

export const exampleRoot = (): string =>
  fileURLToPath(new URL("../../../examples/checkout", import.meta.url));

export const decl = (claimId: string, name: string): Declaration => ({
  claimId,
  testId: `x.test.ts::${name}`,
  framework: "fake",
  file: "x.test.ts",
  name,
});

export type FakeOptions = {
  readonly declarations: readonly Declaration[];
  readonly discoverFails?: boolean;
  /** Receives the handles map passed to `discover`. */
  readonly onDiscover?: (handles: ReadonlyMap<string, Claim>) => void;
};

/** Test double: a static adapter returning fixed declarations. */
export const fakeAdapter = (o: FakeOptions): Adapter => ({
  name: "fake",
  discover: (_root, handles) => {
    o.onDiscover?.(handles);
    return o.discoverFails === true
      ? taskLeft<string, AdapterDiscovery>("boom-discover")
      : taskRight<AdapterDiscovery, string>({ declarations: o.declarations, diagnostics: [] });
  },
});

export const passed = (d: Declaration): ExecutionResult => ({
  testId: d.testId,
  framework: "fake",
  state: "passed",
  durationMs: 1,
});

export const failed = (d: Declaration): ExecutionResult => ({ ...passed(d), state: "failed", error: "nope" });
