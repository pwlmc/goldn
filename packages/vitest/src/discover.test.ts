import { describe, expect, it } from "vitest";
import { handleKey } from "@goldn/core";
import type { Claim } from "@goldn/core";
import { discoverInSource } from "./discover.ts";

const src = (lines: readonly string[]): string => lines.join("\n");
const claim = (id: string, description: string): Claim => ({ id, description });
const none: ReadonlyMap<string, Claim> = new Map();
const handles: ReadonlyMap<string, Claim> = new Map([
  ["x.claim.ts#successfulPayment", claim("checkout.successful-payment", "A payment succeeds")],
  ["x.claim.ts#other", claim("a.other", "Something else holds")],
  ["y.claim.ts#other", claim("b.other", "Another thing holds")],
]);

describe("discoverInSource", () => {
  it("names nested describes and records line numbers", () => {
    const r = discoverInSource("a/x.test.ts", src([
      `import { other } from "../x.claim.ts";`,
      `describe("outer", () => {`,
      `  describe.skip("inner", () => {`,
      `    it("works", satisfies(other, async () => {}));`,
      `  });`,
      `});`,
    ]), handles);
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations).toEqual([
      { claimId: "a.other", testId: "a/x.test.ts::outer > inner > works", framework: "vitest", file: "a/x.test.ts", name: "outer > inner > works", line: 4 },
    ]);
  });

  it("emits one declaration per claim for array form and modifiers", () => {
    const r = discoverInSource("x.spec.ts", `import { other, successfulPayment } from "./x.claim.ts";\ntest.only(\`t\`, satisfies([other, successfulPayment], () => {}));`, handles);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "checkout.successful-payment"]);
    expect(new Set(r.declarations.map((d) => d.testId)).size).toBe(1);
  });

  it("finds satisfies when it is not the last argument", () => {
    const r = discoverInSource("x.test.ts", `import { other } from "./x.claim.ts";\nit("t", satisfies(other, () => {}), 5000);`, handles);
    expect(r.declarations).toHaveLength(1);
  });

  it("ignores tests without satisfies", () => {
    const r = discoverInSource("x.test.ts", `it("plain", () => {}); test("p2", async () => { foo("a.b"); });`, none);
    expect(r).toEqual({ declarations: [], diagnostics: [] });
  });

  it("reports non-literal claim ids and titles without declarations", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { other } from "./x.claim.ts";`,
      `const id = "a.b";`,
      `it("t", satisfies(id, () => {}));`,
      `it(name, satisfies(other, () => {}));`,
      `describe(dyn, () => { it("t", satisfies(other, () => {})); });`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(3);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.file === "x.test.ts" && d.severity === "error")).toBe(true);
  });

  it("rejects string and template literal claim references", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { other } from "./x.claim.ts";`,
      `it("a", satisfies("a.b", () => {}));`,
      `it("b", satisfies(\`a.b\`, () => {}));`,
      `it("c", satisfies([other, "a.other"], () => {}));`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(3);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.severity === "error" && /not string ids/.test(d.message))).toBe(true);
  });

  it("resolves imported handles, renamed imports and array form", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { successfulPayment, other as o } from "./x.claim.ts";`,
      `it("a", satisfies(successfulPayment, () => {}));`,
      `it("b", satisfies(o, () => {}));`,
      `it("c", satisfies([successfulPayment, o], () => {}));`,
    ]), handles);
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
      ["a", "checkout.successful-payment"],
      ["b", "a.other"],
      ["c", "checkout.successful-payment"],
      ["c", "a.other"],
    ]);
  });

  it("reports identifiers absent from handles", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { missing } from "./x.claim.ts";`,
      `it("a", satisfies(missing, () => {}));`,
      `it("b", satisfies([missing, nope], () => {}));`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(2);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.severity === "error")).toBe(true);
  });

  it("keeps the same handle twice as two declarations for duplicate detection", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { other } from "./x.claim.ts";`,
      `it("a", satisfies([other, other], () => {}));`,
    ]), handles);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "a.other"]);
  });

  const diag = (lines: readonly string[]) => discoverInSource("x.test.ts", src(lines), handles);
  const imp = `import { other } from "./x.claim.ts";`;

  it("maps the same name from different modules to their own ids", () => {
    const r = diag([
      `import { other } from "./x.claim.ts";`,
      `import { other as o2 } from "./y.claim.ts";`,
      `it("a", satisfies(other, () => {}));`,
      `it("b", satisfies(o2, () => {}));`,
    ]);
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "b.other"]);
  });

  it("resolves relative to the test file and .js to its .ts twin", () => {
    const r = discoverInSource("src/t/x.test.ts", src([
      `import { f } from "../c.claim.js";`,
      `it("a", satisfies(f, () => {}));`,
    ]), new Map([["src/c.claim.ts#f", claim("c.f", "C holds")]]));
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["c.f"]);
  });

  it("rejects imports from modules not in handles, even if the name matches another module", () => {
    const r = diag([`import { other } from "./z.claim.ts";`, `it("a", satisfies(other, () => {}));`]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
  });

  it.each([
    ["parameter", [`describe("d", (other) => { it("b", satisfies(other, () => {})); });`]],
    ["destructured parameter", [`describe("d", ({ other }) => { it("b", satisfies(other, () => {})); });`]],
    ["block const", [`describe("d", () => { const other = "a.b"; it("b", satisfies(other, () => {})); });`]],
    ["catch variable", [`try {} catch (other) { it("b", satisfies(other, () => {})); }`]],
    ["function declaration", [`describe("d", () => { function other() {} it("b", satisfies(other, () => {})); });`]],
  ])("rejects a handle shadowed by %s", (_n, body) => {
    const r = diag([imp, ...body]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toMatch(/shadowed/);
  });

  it("rejects local declarations and bare packages", () => {
    const r = diag([
      `const other = "a.b";`,
      `it("a", satisfies(other, () => {}));`,
    ]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
    for (const head of [
      `import { other } from "claims-pkg";`,
      `import type { other } from "./x.claim.ts";`,
    ]) {
      const q = diag([head, `it("a", satisfies(other, () => {}));`]);
      expect(q.declarations).toEqual([]);
      expect(q.diagnostics).toHaveLength(1);
    }
  });

  describe("titles taken from a claim description", () => {
    it("uses the description of an imported handle as the test and the describe title", () => {
      const r = diag([
        `import { other, successfulPayment } from "./x.claim.ts";`,
        `describe(successfulPayment.description, () => {`,
        `  it(other.description, satisfies(other, () => {}));`,
        `});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        {
          claimId: "a.other",
          testId: "x.test.ts::A payment succeeds > Something else holds",
          framework: "vitest",
          file: "x.test.ts",
          name: "A payment succeeds > Something else holds",
          line: 3,
        },
      ]);
    });

    it("takes the description of the handle's own module when two modules export the same name", () => {
      const r = diag([
        `import { other } from "./x.claim.ts";`,
        `import { other as o2 } from "./y.claim.ts";`,
        `it(o2.description, satisfies(other, () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.claimId, d.name])).toEqual([["a.other", "Another thing holds"]]);
    });

    it("mixes literal and description titles", () => {
      const r = diag([imp, `describe("group", () => { it(other.description, satisfies(other, () => {})); });`]);
      expect(r.declarations.map((d) => d.name)).toEqual(["group > Something else holds"]);
    });

    it("ignores description titles on tests that do not declare a claim", () => {
      const r = diag([imp, `it(other.description, () => {});`]);
      expect(r).toEqual({ declarations: [], diagnostics: [] });
    });

    it.each([
      ["a shadowed handle", [imp, `describe("d", (other) => { it(other.description, satisfies(other, () => {})); });`], /shadowed/],
      ["a local object", [imp, `const x = { description: "t" };`, `it(x.description, satisfies(other, () => {}));`], /named import/],
      ["an unknown handle", [imp, `import { missing } from "./x.claim.ts";`, `it(missing.description, satisfies(other, () => {}));`], /not a known claim handle/],
      ["a namespace member that is not a claim handle", [imp, `import * as ns from "./x.claim.ts";`, `it(ns.missing.description, satisfies(other, () => {}));`], /not a known claim handle/],
      ["another property", [imp, `it(other.id, satisfies(other, () => {}));`], /string literal or the `description`/],
      ["a describe title that does not resolve", [imp, `import { nope } from "./z.claim.ts";`, `describe(nope.description, () => { it("b", satisfies(other, () => {})); });`], /named import|not a known claim handle/],
    ])("rejects %s", (_name, lines, message) => {
      const r = diag(lines);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });
  });

  describe("namespace imports", () => {
    const head = `import * as c from "./x.claim.ts";`;
    const run = (lines: readonly string[], file = "x.test.ts", imports = head) =>
      discoverInSource(file, src([imports, ...lines]), handles);

    it("resolves a member as a claim reference and as a title", () => {
      const r = run([`it(c.other.description, satisfies(c.other, () => {}));`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        { claimId: "a.other", testId: "x.test.ts::Something else holds", framework: "vitest", file: "x.test.ts", name: "Something else holds", line: 2 },
      ]);
    });

    it("accepts members in an array, next to named imports", () => {
      const r = run(
        [`it("t", satisfies([c.other, c.successfulPayment, o], () => {}));`],
        "x.test.ts",
        `${head}\nimport { other as o } from "./y.claim.ts";`,
      );
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "checkout.successful-payment", "b.other"]);
    });

    it("keeps same-named exports of different modules apart", () => {
      const r = run(
        [`it("one", satisfies(a.other, () => {}));`, `it("two", satisfies(b.other, () => {}));`],
        "x.test.ts",
        `import * as a from "./x.claim.ts";\nimport * as b from "./y.claim.ts";`,
      );
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "a.other"],
        ["two", "b.other"],
      ]);
    });

    it("resolves the module relative to the test file", () => {
      const r = run([`it("t", satisfies(c.other, () => {}));`], "a/x.test.ts", `import * as c from "../x.claim.ts";`);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other"]);
    });

    it.each([
      ["a member the module does not export", [`it("a", satisfies(c.missing, () => {}));`], /"c\.missing" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["the namespace itself", [`it("a", satisfies(c, () => {}));`], /namespace import, not a claim handle/],
      ["the namespace's description as a title", [`it(c.description, satisfies(c.other, () => {}));`], /namespace import, not a claim handle/],
      ["a nested member", [`it("a", satisfies(c.other.id, () => {}));`], /"c\.other\.id" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["a computed element access", [`it("a", satisfies(c[name], () => {}));`], /imported claim handle or an array/],
      ["a namespace shadowed by a parameter", [`describe("d", (c) => { it("a", satisfies(c.other, () => {})); });`], /shadowed/],
    ])("rejects %s", (_name, lines, message) => {
      const r = run(lines);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });

    it.each([
      ["a package", `import * as c from "claims-pkg";`],
      ["a type-only import", `import type * as c from "./x.claim.ts";`],
    ])("rejects a namespace from %s", (_name, imports) => {
      const r = run([`it("a", satisfies(c.other, () => {}));`], "x.test.ts", imports);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
    });

    it("resolves `c.default` like any other member", () => {
      const withDefault: ReadonlyMap<string, Claim> = new Map([...handles, ["x.claim.ts#default", claim("d.default", "A default claim")]]);
      const r = discoverInSource("x.test.ts", src([head, `it("a", satisfies(c.default, () => {}));`]), withDefault);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["d.default"]);
    });
  });

  describe("default exports", () => {
    const withDefault: ReadonlyMap<string, Claim> = new Map([
      ...handles,
      ["x.claim.ts#default", claim("d.default", "A default claim")],
      ["y.claim.ts#default", claim("e.default", "Another default claim")],
    ]);
    const run = (lines: readonly string[], known = withDefault) => discoverInSource("x.test.ts", src(lines), known);

    it.each([
      ["a default import", `import d from "./x.claim.ts";`],
      ["a default import next to named ones", `import d, { other } from "./x.claim.ts";`],
      ["a default import next to a namespace", `import d, * as c from "./x.claim.ts";`],
      ["`default as`", `import { default as d } from "./x.claim.ts";`],
    ])("resolves %s, as a reference and as a title", (_name, imports) => {
      const r = run([imports, `it(d.description, satisfies(d, () => {}));`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        { claimId: "d.default", testId: "x.test.ts::A default claim", framework: "vitest", file: "x.test.ts", name: "A default claim", line: 2 },
      ]);
    });

    it("keys a default export by its module, whatever the local name", () => {
      const r = run([
        `import first from "./x.claim.ts";`,
        `import second from "./y.claim.ts";`,
        `it("one", satisfies(first, () => {}));`,
        `it("two", satisfies(second, () => {}));`,
      ]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "d.default"],
        ["two", "e.default"],
      ]);
    });

    it.each([
      ["a module with no default claim", `import d from "./z.claim.ts";`, /not a known claim handle/],
      ["a type-only default import", `import type d from "./x.claim.ts";`, /named import, a default import/],
      ["a default import from a package", `import d from "claims-pkg";`, /named import, a default import/],
    ])("rejects %s", (_name, imports, message) => {
      const r = run([imports, `it("a", satisfies(d, () => {}));`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });
  });

  describe("claim packs", () => {
    const packs: ReadonlyMap<string, Claim> = new Map([
      [handleKey("x.claim.ts", "checkoutClaims", "failedPayment"), claim("checkout.failed-payment", "A failed payment leaves the order unpaid")],
      [handleKey("x.claim.ts", "checkoutClaims", "successfulPayment"), claim("checkout.successful-payment", "A successful payment completes the checkout")],
      [handleKey("x.claim.ts", "checkoutClaims", "needs-quotes"), claim("checkout.needs-quotes", "A key that is not an identifier")],
      [handleKey("y.claim.ts", "checkoutClaims", "failedPayment"), claim("other.failed-payment", "Another failure")],
      [handleKey("x.claim.ts", "default", "emptyCart"), claim("cart.empty-cart", "An empty cart cannot be checked out")],
      [handleKey("x.claim.ts", "a.b"), claim("alias.export", "An export named a.b")],
      [handleKey("x.claim.ts", "a", "b"), claim("alias.member", "Key b of pack a")],
    ]);
    const run = (lines: readonly string[]) => discoverInSource("x.test.ts", src(lines), packs);

    it("resolves pack.key as a claim reference and as a title", () => {
      const r = run([
        `import { checkoutClaims } from "./x.claim.ts";`,
        `it(checkoutClaims.failedPayment.description, satisfies(checkoutClaims.failedPayment, () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        {
          claimId: "checkout.failed-payment",
          testId: "x.test.ts::A failed payment leaves the order unpaid",
          framework: "vitest",
          file: "x.test.ts",
          name: "A failed payment leaves the order unpaid",
          line: 2,
        },
      ]);
    });

    it("accepts keys of an aliased pack in an array", () => {
      const r = run([
        `import { checkoutClaims as cc } from "./x.claim.ts";`,
        `it("t", satisfies([cc.failedPayment, cc.successfulPayment], () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["checkout.failed-payment", "checkout.successful-payment"]);
    });

    it("resolves a default-exported pack and a pack reached through a namespace", () => {
      const r = run([
        `import cart from "./x.claim.ts";`,
        `import * as all from "./x.claim.ts";`,
        `it("one", satisfies(cart.emptyCart, () => {}));`,
        `it("two", satisfies(all.default.emptyCart, () => {}));`,
        `it("three", satisfies(all.checkoutClaims.successfulPayment, () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "cart.empty-cart"],
        ["two", "cart.empty-cart"],
        ["three", "checkout.successful-payment"],
      ]);
    });

    it("keeps same-named packs of different modules apart", () => {
      const r = run([
        `import { checkoutClaims as a } from "./x.claim.ts";`,
        `import { checkoutClaims as b } from "./y.claim.ts";`,
        `it("one", satisfies(a.failedPayment, () => {}));`,
        `it("two", satisfies(b.failedPayment, () => {}));`,
      ]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "checkout.failed-payment"],
        ["two", "other.failed-payment"],
      ]);
    });

    it.each([
      ["a key the pack does not have", `it("a", satisfies(checkoutClaims.missing, () => {}));`, /"checkoutClaims\.missing" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["the pack itself", `it("a", satisfies(checkoutClaims, () => {}));`, /not a known claim handle/],
      ["a member of a key", `it("a", satisfies(checkoutClaims.failedPayment.id, () => {}));`, /nested too deep/],
      ["a member of a key through a namespace", `it("a", satisfies(all.checkoutClaims.failedPayment.id, () => {}));`, /nested too deep/],
      ["a destructured key", `const { failedPayment } = checkoutClaims;\nit("a", satisfies(failedPayment, () => {}));`, /named import/],
      ["a pack shadowed by a parameter", `describe("d", (checkoutClaims) => { it("a", satisfies(checkoutClaims.failedPayment, () => {})); });`, /shadowed/],
      ["a computed key", `it("a", satisfies(checkoutClaims[key], () => {}));`, /imported claim handle or an array/],
    ])("rejects %s", (_name, body, message) => {
      const r = run([`import { checkoutClaims } from "./x.claim.ts";`, `import * as all from "./x.claim.ts";`, body]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });

    it("resolves literal bracket keys: for a key that is not an identifier, and for any member", () => {
      const r = run([
        `import { checkoutClaims } from "./x.claim.ts";`,
        `import * as all from "./x.claim.ts";`,
        `it("one", satisfies(checkoutClaims["needs-quotes"], () => {}));`,
        `it("two", satisfies(all["checkoutClaims"]["failedPayment"], () => {}));`,
        `it(checkoutClaims["needs-quotes"].description, satisfies(checkoutClaims['failedPayment'], () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "checkout.needs-quotes"],
        ["two", "checkout.failed-payment"],
        ["A key that is not an identifier", "checkout.failed-payment"],
      ]);
    });

    it("resolves a bracket key on a namespace of plain claims", () => {
      const r = discoverInSource("x.test.ts", src([`import * as c from "./x.claim.ts";`, `it("t", satisfies(c["other"], () => {}));`]), handles);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other"]);
    });

    it("keeps an export named `a.b` apart from key `b` of pack `a`", () => {
      const r = run([
        `import { "a.b" as ab, a } from "./x.claim.ts";`,
        `it("one", satisfies(ab, () => {}));`,
        `it("two", satisfies(a.b, () => {}));`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "alias.export"],
        ["two", "alias.member"],
      ]);
    });
  });

  describe("tests that share a full title", () => {
    // Two claims may share a description (their ids differ); titling both tests with it makes the titles collide.
    const sameWords: ReadonlyMap<string, Claim> = new Map([
      ["x.claim.ts#one", claim("t.one", "Same words")],
      ["x.claim.ts#two", claim("t.two", "Same words")],
    ]);
    const head = `import { one, two } from "./x.claim.ts";`;
    const twins = (lines: readonly string[]) => discoverInSource("x.test.ts", src([head, ...lines]), sameWords);

    it("drops and reports tests titled with the description of two claims that share it", () => {
      const r = twins([`it(one.description, satisfies(one, () => {}));`, `it(two.description, satisfies(two, () => {}));`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toEqual([expect.objectContaining({ severity: "error", code: "duplicate-test-title", file: "x.test.ts" })]);
      expect(r.diagnostics[0]?.message).toContain(`"Same words" (at 2:1, 3:1)`);
    });

    it("also catches shared literal titles and leaves the other tests of the file alone", () => {
      const r = diag([imp, `it("t", satisfies(other, () => {}));`, `it("t", satisfies(other, () => {}));`, `it("u", satisfies(other, () => {}));`]);
      expect(r.declarations.map((d) => d.name)).toEqual(["u"]);
      expect(r.diagnostics).toHaveLength(1);
    });

    it("allows the same title under different describes, and one test for several claims", () => {
      const r = twins([
        `describe("a", () => { it(one.description, satisfies(one, () => {})); });`,
        `describe("b", () => { it(one.description, satisfies([one, two], () => {})); });`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.claimId, d.name])).toEqual([
        ["t.one", "a > Same words"],
        ["t.one", "b > Same words"],
        ["t.two", "b > Same words"],
      ]);
    });

    it("tells two calls on one line apart", () => {
      const r = diag([imp, `it("t", satisfies(other, () => {})); it("t", satisfies(other, () => {}));`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toContain(`(at 2:1, 2:38)`);
    });

    it("counts a plain test with the same title, since its result would merge into the declared one", () => {
      const r = diag([imp, `it("t", satisfies(other, () => {}));`, `it("t", () => {});`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toEqual([expect.objectContaining({ code: "duplicate-test-title" })]);
    });

    it("ignores plain tests that share a title when none of them declares a claim", () => {
      const r = diag([imp, `it("t", () => {});`, `it("t", () => {});`, `it("u", satisfies(other, () => {}));`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.name)).toEqual(["u"]);
    });
  });
});
