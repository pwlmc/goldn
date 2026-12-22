import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { vitestAdapter } from "@goldn/vitest";
import { main } from "../src/main.ts";
import { exampleRoot, fixtureRoot } from "./helpers.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const vitestBin = join(repoRoot, "node_modules/vitest/vitest.mjs");
const reporter = join(repoRoot, "packages/vitest/src/reporter.ts");

const testFilesIn = (dir: string): readonly string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".test.ts") && !f.split("/").includes("node_modules"))
    .sort();

const WORKSPACE_SOURCES = String.raw`/packages\/(core|vitest|cli)\/src\//`;

const tempDirs: string[] = [];
afterEach(() => {
  tempDirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const freshTempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "goldn-e2e-"));
  tempDirs.push(dir);
  return dir;
};

const runProjectTests = (root: string): string => {
  const temp = freshTempDir();
  const resultsDir = join(temp, "results");
  testFilesIn(root).forEach((file, i) => {
    const config = join(temp, `vitest.config.${i}.mjs`);
    const outputFile = join(resultsDir, `vitest-${i}.json`);
    writeFileSync(
      config,
      [
        `export default {`,
        `  root: ${JSON.stringify(root)},`,
        `  resolve: { conditions: ["goldn-source"] },`,
        `  ssr: { resolve: { conditions: ["goldn-source"] } },`,
        `  test: {`,
        `    reporters: [[${JSON.stringify(reporter)}, { outputFile: ${JSON.stringify(outputFile)} }]],`,
        `    server: { deps: { external: [${WORKSPACE_SOURCES}] } },`,
        `  },`,
        `};`,
        ``,
      ].join("\n"),
    );
    spawnSync(process.execPath, [vitestBin, "run", "--config", config, "--root", root, file], {
      cwd: root,
      encoding: "utf8",
    });
  });
  return resultsDir;
};

const cli = async (argv: readonly string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    stdout: (t) => void out.push(t),
    stderr: (t) => void err.push(t),
    cwd: () => process.cwd(),
    adapters: [vitestAdapter],
  });
  return { code, out: out.join(""), err: err.join("") };
};

const statusesOf = (out: string): readonly string[] =>
  out.split("\n").flatMap((l) => {
    const m = /^ {4}\S+ (passed|failed|inconclusive|declared|covered|uncovered) .*\(([^()]+)\)$/.exec(l);
    return m === null ? [] : [`${m[2]}=${m[1]}`];
  });

const failedId = "checkout.mark-the-order-as-failed-when-the-payment-is-declined";
const successId = "checkout.mark-the-order-as-paid-when-the-payment-is-approved";
const formatId = "checkout.format-order-totals-as-dollars-with-two-decimals";
const refundId = "checkout.refund-the-order-when-the-order-is-paid-and-a-refund-is-requested";

describe("e2e: project test processes write results, goldn analyzes them", () => {
  it("failing fixture: the failing test fails its claim", async () => {
    const root = fixtureRoot("failing");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(statusesOf(r.out)).toEqual(["fixture.broken-feature=failed"]);
    expect(r.code).toBe(1);
  }, 60_000);

  it("checkout example (two processes, two results files) covers passed, inconclusive, uncovered", async () => {
    const root = exampleRoot();
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(statusesOf(r.out).toSorted()).toEqual(
      [
        `${successId}=passed`,
        `${failedId}=passed`,
        `${formatId}=inconclusive`,
        `${refundId}=uncovered`,
      ].toSorted(),
    );
    expect(r.code).toBe(1);
  }, 60_000);

  it("--claim reports only that claim", async () => {
    const root = exampleRoot();
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--claim", failedId, "--verbose"]);
    expect(statusesOf(r.out)).toEqual([`${failedId}=passed`]);
    expect(r.code).toBe(0);
  }, 60_000);

  it("by default prints one line per claims file with its test time, and expands only the claims that need attention", async () => {
    const root = exampleRoot();
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root]);
    expect(r.out).toMatch(/^ {2}○ src\/checkout\.claim\.ts \(4 claims\) \d+ms$/m);
    expect(statusesOf(r.out).toSorted()).toEqual([`${formatId}=inconclusive`, `${refundId}=uncovered`].toSorted());
    expect(r.out).toMatch(/^ Claim Files {2}1 uncovered \(1\)$/m);
    expect(r.out).toMatch(/^ {6}Claims {2}1 uncovered \| 1 inconclusive \| 2 passed \(4\)$/m);
    expect(r.out).toMatch(/^ {4}Start at {2}\d\d:\d\d:\d\d$/m);
    expect(r.out).toMatch(/^ {4}Duration {2}\d+(ms|\.\d\ds)$/m);
  }, 60_000);

  it("groups claims under the claims file that defines them", async () => {
    const root = fixtureRoot("same-name");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root]);
    expect(r.out).toMatch(/^ {2}✘ a\/a\.claim\.ts \(1 claim\) \d+ms$/m);
    expect(r.out).toMatch(/^ {2}✔ b\/b\.claim\.ts \(1 claim\) \d+ms$/m);
    expect(statusesOf(r.out)).toEqual(["samename.a=failed"]);
  }, 60_000);

  it("same-named handles in different modules are attributed to their own tests (a.test.ts and b.test.ts in separate processes)", async () => {
    const root = fixtureRoot("same-name");
    const resultsDir = runProjectTests(root);
    expect(readdirSync(resultsDir)).toHaveLength(2);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(statusesOf(r.out).toSorted()).toEqual(["samename.a=failed", "samename.b=passed"]);
  }, 60_000);

  it("a shadowed identifier is unresolvable and never covers the claim", async () => {
    const root = fixtureRoot("shadowed");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).toContain("unresolvable-declaration");
    expect(statusesOf(r.out)).toEqual(["shadowed.feature=uncovered"]);
    expect(r.code).toBe(1);
  }, 60_000);

  it("a test titled by satisfies(claim) is matched to the title the reporter records", async () => {
    const root = fixtureRoot("described");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out)).toEqual(["fixture.titled=passed"]);
    expect(r.code).toBe(0);
  }, 60_000);

  it("a handle used through a namespace import is matched to its test and passes", async () => {
    const root = fixtureRoot("namespaced");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out)).toEqual(["fixture.namespaced=passed"]);
    expect(r.code).toBe(0);
  }, 60_000);

  it("a default-exported claim imported as a default is matched to its test and passes", async () => {
    const root = fixtureRoot("default-export");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out)).toEqual(["fixture.default-export=passed"]);
    expect(r.code).toBe(0);
  }, 60_000);

  it("claim scopes: claims in an exported object (named, default, through a namespace, a quoted key) and nested scopes resolve to prefixed ids, grouped under their file", async () => {
    const root = fixtureRoot("scopes");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out).toSorted()).toEqual(
      [
        "cart.empty-cart=passed",
        "checkout.needs-quotes=passed",
        "checkout.payments.failed=passed",
        "checkout.payments.successful=passed",
        "checkout.refund=uncovered",
      ].toSorted(),
    );
    expect(r.out).toMatch(/^ {2}○ scopes\.claim\.ts \(5 claims\) \d+ms$/m);
    expect(r.code).toBe(1);
  }, 60_000);

  it("should/when chains: only the last node of a chain is a claim, so a shared base is neither reported nor uncovered", async () => {
    const root = fixtureRoot("chains");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out).toSorted()).toEqual(
      [
        "checkout.fail-the-order-when-the-card-is-expired-and-the-retry-limit-is-reached=passed",
        "checkout.fail-the-order-when-the-payment-is-declined=passed",
        "checkout.keep-the-cart=uncovered",
      ].toSorted(),
    );
    expect(r.out).toMatch(/^ {2}○ chains\.claim\.ts \(3 claims\) \d+ms$/m);
    expect(r.code).toBe(1);
  }, 60_000);

  it("a generated title is refused when two claims have the same description: neither claim is covered", async () => {
    const root = fixtureRoot("same-description");
    const r = await cli(["coverage", "--cwd", root, "--verbose"]);
    expect(r.out).toContain("have the same description");
    expect(statusesOf(r.out).toSorted()).toEqual(["samedesc.first=uncovered", "samedesc.second=uncovered"]);
    expect(r.code).toBe(1);
  }, 60_000);

  it("an explicit title makes claims with the same description usable: each test is matched to its own claim", async () => {
    const root = fixtureRoot("same-description-titled");
    const resultsDir = runProjectTests(root);
    const r = await cli(["evidence", resultsDir, "--cwd", root, "--verbose"]);
    expect(r.out).not.toContain("unresolvable-declaration");
    expect(statusesOf(r.out).toSorted()).toEqual(["samedesc.first=passed", "samedesc.second=passed"]);
    expect(r.code).toBe(0);
  }, 60_000);

  it("coverage: static statuses, no tests run, no results directory created", async () => {
    const root = exampleRoot();
    const existedBefore = existsSync(join(root, "goldn-results"));
    const r = await cli(["coverage", "--cwd", root, "--verbose"]);
    expect(r.out).toMatch(/^ {2}○ src\/checkout\.claim\.ts \(4 claims\)$/m);
    expect(r.out).toContain("static analysis: no tests were run");
    expect(statusesOf(r.out).toSorted()).toEqual(
      [
        `${successId}=covered`,
        `${failedId}=covered`,
        `${formatId}=covered`,
        `${refundId}=uncovered`,
      ].toSorted(),
    );
    expect(r.code).toBe(1);
    expect(existsSync(join(root, "goldn-results"))).toBe(existedBefore);
  }, 60_000);

  it("coverage on the failing fixture: covered, exit 0", async () => {
    const root = fixtureRoot("failing");
    const existedBefore = existsSync(join(root, "goldn-results"));
    const r = await cli(["coverage", "--cwd", root, "--verbose"]);
    expect(statusesOf(r.out)).toEqual(["fixture.broken-feature=covered"]);
    expect(r.code).toBe(0);
    expect(existsSync(join(root, "goldn-results"))).toBe(existedBefore);
  }, 60_000);

  it("coverage attributes each claim to the file that declares it, even when one claims file imports another", async () => {
    const r = await cli(["coverage", "--cwd", fixtureRoot("cross-import")]);
    expect(r.out).toMatch(/^ {2}○ a\.claim\.ts \(1 claim\)$/m);
    expect(r.out).toMatch(/^ {2}○ b\.claim\.ts \(1 claim\)$/m);
    expect(r.out).toMatch(/^ Claim Files {2}2 uncovered \(2\)$/m);
    expect(r.out).toMatch(/^ {6}Claims {2}2 uncovered \(2\)$/m);
    expect(statusesOf(r.out).toSorted()).toEqual(["cross.a=uncovered", "cross.b=uncovered"]);
  }, 60_000);
});

