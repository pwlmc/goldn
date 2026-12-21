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
      `    it(satisfies(other, "works"), async () => {});`,
      `  });`,
      `});`,
    ]), handles);
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations).toEqual([
      { claimId: "a.other", testId: "a/x.test.ts::outer > inner > works", framework: "vitest", file: "a/x.test.ts", name: "outer > inner > works", line: 4 },
    ]);
  });

  it("emits one declaration per claim for array form and modifiers", () => {
    const r = discoverInSource("x.spec.ts", `import { other, successfulPayment } from "./x.claim.ts";\ntest.only(satisfies([other, successfulPayment]), () => {});`, handles);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "checkout.successful-payment"]);
    expect(new Set(r.declarations.map((d) => d.testId)).size).toBe(1);
    expect(r.declarations[0]?.name).toBe("Something else holds and a payment succeeds");
  });

  it("finds the declaration when the test has more arguments", () => {
    const r = discoverInSource("x.test.ts", `import { other } from "./x.claim.ts";\nit(satisfies(other, "t"), () => {}, 5000);`, handles);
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
      `it(satisfies(id, "t"), () => {});`,
      `it(satisfies(other, name), () => {});`,
      `describe(dyn, () => { it(satisfies(other, "t"), () => {}); });`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(3);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.file === "x.test.ts" && d.severity === "error")).toBe(true);
  });

  it("rejects string and template literal claim references", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { other } from "./x.claim.ts";`,
      `it(satisfies("a.b", "a"), () => {});`,
      `it(satisfies(\`a.b\`, "b"), () => {});`,
      `it(satisfies([other, "a.other"], "c"), () => {});`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(3);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.severity === "error" && /not string ids/.test(d.message))).toBe(true);
  });

  it("resolves imported handles, renamed imports and array form", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { successfulPayment, other as o } from "./x.claim.ts";`,
      `it(satisfies(successfulPayment, "a"), () => {});`,
      `it(satisfies(o, "b"), () => {});`,
      `it(satisfies([successfulPayment, o], "c"), () => {});`,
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
      `it(satisfies(missing, "a"), () => {});`,
      `it(satisfies([missing, nope], "b"), () => {});`,
    ]), handles);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(2);
    expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.severity === "error")).toBe(true);
  });

  it("keeps the same handle twice as two declarations for duplicate detection", () => {
    const r = discoverInSource("x.test.ts", src([
      `import { other } from "./x.claim.ts";`,
      `it(satisfies([other, other], "a"), () => {});`,
    ]), handles);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "a.other"]);
  });

  const diag = (lines: readonly string[]) => discoverInSource("x.test.ts", src(lines), handles);
  const imp = `import { other } from "./x.claim.ts";`;

  it("maps the same name from different modules to their own ids", () => {
    const r = diag([
      `import { other } from "./x.claim.ts";`,
      `import { other as o2 } from "./y.claim.ts";`,
      `it(satisfies(other, "a"), () => {});`,
      `it(satisfies(o2, "b"), () => {});`,
    ]);
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "b.other"]);
  });

  it("resolves relative to the test file and .js to its .ts twin", () => {
    const r = discoverInSource("src/t/x.test.ts", src([
      `import { f } from "../c.claim.js";`,
      `it(satisfies(f, "a"), () => {});`,
    ]), new Map([["src/c.claim.ts#f", claim("c.f", "C holds")]]));
    expect(r.diagnostics).toEqual([]);
    expect(r.declarations.map((d) => d.claimId)).toEqual(["c.f"]);
  });

  it("rejects imports from modules not in handles, even if the name matches another module", () => {
    const r = diag([`import { other } from "./z.claim.ts";`, `it(satisfies(other, "a"), () => {});`]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
  });

  it.each([
    ["parameter", [`describe("d", (other) => { it(satisfies(other, "b"), () => {}); });`]],
    ["destructured parameter", [`describe("d", ({ other }) => { it(satisfies(other, "b"), () => {}); });`]],
    ["block const", [`describe("d", () => { const other = "a.b"; it(satisfies(other, "b"), () => {}); });`]],
    ["catch variable", [`try {} catch (other) { it(satisfies(other, "b"), () => {}); }`]],
    ["function declaration", [`describe("d", () => { function other() {} it(satisfies(other, "b"), () => {}); });`]],
  ])("rejects a handle shadowed by %s", (_n, body) => {
    const r = diag([imp, ...body]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
    expect(r.diagnostics[0]?.message).toMatch(/shadowed/);
  });

  it("rejects local declarations and bare packages", () => {
    const r = diag([
      `const other = "a.b";`,
      `it(satisfies(other, "a"), () => {});`,
    ]);
    expect(r.declarations).toEqual([]);
    expect(r.diagnostics).toHaveLength(1);
    for (const head of [
      `import { other } from "claims-pkg";`,
      `import type { other } from "./x.claim.ts";`,
    ]) {
      const q = diag([head, `it(satisfies(other, "a"), () => {});`]);
      expect(q.declarations).toEqual([]);
      expect(q.diagnostics).toHaveLength(1);
    }
  });

  describe("titles taken from a claim description", () => {
    it("uses the description of an imported handle as a describe title, and generates the test title from the claim", () => {
      const r = diag([
        `import { other, successfulPayment } from "./x.claim.ts";`,
        `describe(successfulPayment.description, () => {`,
        `  it(satisfies(other), () => {});`,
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
        `it(satisfies(other), () => {});`,
        `it(satisfies(o2), () => {});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.claimId, d.name])).toEqual([
        ["a.other", "Something else holds"],
        ["b.other", "Another thing holds"],
      ]);
    });

    it("mixes literal describe titles and a generated test title", () => {
      const r = diag([imp, `describe("group", () => { it(satisfies(other), () => {}); });`]);
      expect(r.declarations.map((d) => d.name)).toEqual(["group > Something else holds"]);
    });

    it("ignores description titles on tests that do not declare a claim", () => {
      const r = diag([imp, `it(other.description, () => {});`]);
      expect(r).toEqual({ declarations: [], diagnostics: [] });
    });

    it.each([
      ["a shadowed handle", [imp, `describe("d", (other) => { describe(other.description, () => { it(satisfies(other, "t"), () => {}); }); });`], /shadowed/],
      ["a local object", [imp, `const x = { description: "t" };`, `describe(x.description, () => { it(satisfies(other, "t"), () => {}); });`], /named import/],
      ["an unknown handle", [imp, `import { missing } from "./x.claim.ts";`, `describe(missing.description, () => { it(satisfies(other, "t"), () => {}); });`], /not a known claim handle/],
      ["a namespace member that is not a claim handle", [imp, `import * as ns from "./x.claim.ts";`, `describe(ns.missing.description, () => { it(satisfies(other, "t"), () => {}); });`], /not a known claim handle/],
      ["another property", [imp, `describe(other.id, () => { it(satisfies(other, "t"), () => {}); });`], /string literal or the `description`/],
      ["a describe title that does not resolve", [imp, `import { nope } from "./z.claim.ts";`, `describe(nope.description, () => { it(satisfies(other, "b"), () => {}); });`], /named import|not a known claim handle/],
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

    it("resolves a member as a claim reference and generates the test title from it", () => {
      const r = run([`it(satisfies(c.other), () => {});`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        { claimId: "a.other", testId: "x.test.ts::Something else holds", framework: "vitest", file: "x.test.ts", name: "Something else holds", line: 2 },
      ]);
    });

    it("accepts members in an array, next to named imports", () => {
      const r = run(
        [`it(satisfies([c.other, c.successfulPayment, o], "t"), () => {});`],
        "x.test.ts",
        `${head}\nimport { other as o } from "./y.claim.ts";`,
      );
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other", "checkout.successful-payment", "b.other"]);
    });

    it("keeps same-named exports of different modules apart", () => {
      const r = run(
        [`it(satisfies(a.other, "one"), () => {});`, `it(satisfies(b.other, "two"), () => {});`],
        "x.test.ts",
        `import * as a from "./x.claim.ts";\nimport * as b from "./y.claim.ts";`,
      );
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "a.other"],
        ["two", "b.other"],
      ]);
    });

    it("resolves the module relative to the test file", () => {
      const r = run([`it(satisfies(c.other, "t"), () => {});`], "a/x.test.ts", `import * as c from "../x.claim.ts";`);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other"]);
    });

    it.each([
      ["a member the module does not export", [`it(satisfies(c.missing, "a"), () => {});`], /"c\.missing" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["the namespace itself", [`it(satisfies(c, "a"), () => {});`], /namespace import, not a claim handle/],
      ["the namespace's description as a describe title", [`describe(c.description, () => { it(satisfies(c.other, "a"), () => {}); });`], /namespace import, not a claim handle/],
      ["a nested member", [`it(satisfies(c.other.id, "a"), () => {});`], /"c\.other\.id" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["a computed element access", [`it(satisfies(c[name], "a"), () => {});`], /imported claim handle or an array/],
      ["a namespace shadowed by a parameter", [`describe("d", (c) => { it(satisfies(c.other, "a"), () => {}); });`], /shadowed/],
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
      const r = run([`it(satisfies(c.other, "a"), () => {});`], "x.test.ts", imports);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
    });

    it("resolves `c.default` like any other member", () => {
      const withDefault: ReadonlyMap<string, Claim> = new Map([...handles, ["x.claim.ts#default", claim("d.default", "A default claim")]]);
      const r = discoverInSource("x.test.ts", src([head, `it(satisfies(c.default, "a"), () => {});`]), withDefault);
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
    ])("resolves %s as a reference and generates the title from it", (_name, imports) => {
      const r = run([imports, `it(satisfies(d), () => {});`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations).toEqual([
        { claimId: "d.default", testId: "x.test.ts::A default claim", framework: "vitest", file: "x.test.ts", name: "A default claim", line: 2 },
      ]);
    });

    it("keys a default export by its module, whatever the local name", () => {
      const r = run([
        `import first from "./x.claim.ts";`,
        `import second from "./y.claim.ts";`,
        `it(satisfies(first, "one"), () => {});`,
        `it(satisfies(second, "two"), () => {});`,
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
      const r = run([imports, `it(satisfies(d, "a"), () => {});`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });
  });

  describe("objects of claims", () => {
    const objects: ReadonlyMap<string, Claim> = new Map([
      [handleKey("x.claim.ts", "checkoutClaims", "failedPayment"), claim("checkout.failed-payment", "A failed payment leaves the order unpaid")],
      [handleKey("x.claim.ts", "checkoutClaims", "successfulPayment"), claim("checkout.successful-payment", "A successful payment completes the checkout")],
      [handleKey("x.claim.ts", "checkoutClaims", "needs-quotes"), claim("checkout.needs-quotes", "A key that is not an identifier")],
      [handleKey("y.claim.ts", "checkoutClaims", "failedPayment"), claim("other.failed-payment", "Another failure")],
      [handleKey("x.claim.ts", "default", "emptyCart"), claim("cart.empty-cart", "An empty cart cannot be checked out")],
      [handleKey("x.claim.ts", "a.b"), claim("alias.export", "An export named a.b")],
      [handleKey("x.claim.ts", "a", "b"), claim("alias.member", "Member b of object a")],
    ]);
    const run = (lines: readonly string[]) => discoverInSource("x.test.ts", src(lines), objects);

    it("resolves object.member as a claim reference and generates the title from it", () => {
      const r = run([
        `import { checkoutClaims } from "./x.claim.ts";`,
        `it(satisfies(checkoutClaims.failedPayment), () => {});`,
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

    it("accepts members of an aliased object in an array", () => {
      const r = run([
        `import { checkoutClaims as cc } from "./x.claim.ts";`,
        `it(satisfies([cc.failedPayment, cc.successfulPayment], "t"), () => {});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["checkout.failed-payment", "checkout.successful-payment"]);
    });

    it("resolves a default-exported object and an object reached through a namespace", () => {
      const r = run([
        `import cart from "./x.claim.ts";`,
        `import * as all from "./x.claim.ts";`,
        `it(satisfies(cart.emptyCart, "one"), () => {});`,
        `it(satisfies(all.default.emptyCart, "two"), () => {});`,
        `it(satisfies(all.checkoutClaims.successfulPayment, "three"), () => {});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "cart.empty-cart"],
        ["two", "cart.empty-cart"],
        ["three", "checkout.successful-payment"],
      ]);
    });

    it("keeps same-named objects of different modules apart", () => {
      const r = run([
        `import { checkoutClaims as a } from "./x.claim.ts";`,
        `import { checkoutClaims as b } from "./y.claim.ts";`,
        `it(satisfies(a.failedPayment, "one"), () => {});`,
        `it(satisfies(b.failedPayment, "two"), () => {});`,
      ]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "checkout.failed-payment"],
        ["two", "other.failed-payment"],
      ]);
    });

    it.each([
      ["a member the object does not have", `it(satisfies(checkoutClaims.missing, "a"), () => {});`, /"checkoutClaims\.missing" imported from "\.\/x\.claim\.ts" is not a known claim handle/],
      ["the object itself", `it(satisfies(checkoutClaims, "a"), () => {});`, /not a known claim handle/],
      ["a member of a key", `it(satisfies(checkoutClaims.failedPayment.id, "a"), () => {});`, /nested too deep/],
      ["a member of a key through a namespace", `it(satisfies(all.checkoutClaims.failedPayment.id, "a"), () => {});`, /nested too deep/],
      ["a destructured key", `const { failedPayment } = checkoutClaims;\nit(satisfies(failedPayment, "a"), () => {});`, /named import/],
      ["an object shadowed by a parameter", `describe("d", (checkoutClaims) => { it(satisfies(checkoutClaims.failedPayment, "a"), () => {}); });`, /shadowed/],
      ["a computed key", `it(satisfies(checkoutClaims[key], "a"), () => {});`, /imported claim handle or an array/],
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
        `it(satisfies(checkoutClaims["needs-quotes"], "one"), () => {});`,
        `it(satisfies(all["checkoutClaims"]["failedPayment"], "two"), () => {});`,
        `it(satisfies(checkoutClaims['failedPayment']), () => {});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "checkout.needs-quotes"],
        ["two", "checkout.failed-payment"],
        ["A failed payment leaves the order unpaid", "checkout.failed-payment"],
      ]);
    });

    it("resolves a bracket key on a namespace of plain claims", () => {
      const r = discoverInSource("x.test.ts", src([`import * as c from "./x.claim.ts";`, `it(satisfies(c["other"], "t"), () => {});`]), handles);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.claimId)).toEqual(["a.other"]);
    });

    it("keeps an export named `a.b` apart from member `b` of export `a`", () => {
      const r = run([
        `import { "a.b" as ab, a } from "./x.claim.ts";`,
        `it(satisfies(ab, "one"), () => {});`,
        `it(satisfies(a.b, "two"), () => {});`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.name, d.claimId])).toEqual([
        ["one", "alias.export"],
        ["two", "alias.member"],
      ]);
    });
  });

  describe("tests that share a full title", () => {
    // Two claims may share a description (their ids differ), so a title generated from it would fit both of them.
    const sameWords: ReadonlyMap<string, Claim> = new Map([
      ["x.claim.ts#one", claim("t.one", "Same words")],
      ["x.claim.ts#two", claim("t.two", "Same words")],
    ]);
    const head = `import { one, two } from "./x.claim.ts";`;
    const twins = (lines: readonly string[]) => discoverInSource("x.test.ts", src([head, ...lines]), sameWords);

    it("refuses a generated title that fits two claims, and names both", () => {
      const r = twins([`it(satisfies(one), () => {});`, `it(satisfies(two), () => {});`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(2);
      expect(r.diagnostics.every((d) => d.code === "unresolvable-declaration" && d.severity === "error")).toBe(true);
      expect(r.diagnostics[0]?.message).toContain(`claims "t.one" and "t.two" have the same description`);
    });

    it("accepts an explicit title for claims that share a description", () => {
      const r = twins([`it(satisfies(one, "in the cart"), () => {});`, `it(satisfies(two, "in the invoice"), () => {});`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.claimId, d.name])).toEqual([
        ["t.one", "in the cart"],
        ["t.two", "in the invoice"],
      ]);
    });

    it("also catches shared literal titles and leaves the other tests of the file alone", () => {
      const r = diag([imp, `it(satisfies(other, "t"), () => {});`, `it(satisfies(other, "t"), () => {});`, `it(satisfies(other, "u"), () => {});`]);
      expect(r.declarations.map((d) => d.name)).toEqual(["u"]);
      expect(r.diagnostics).toHaveLength(1);
    });

    it("allows the same title under different describes, and one test for several claims", () => {
      const r = twins([
        `describe("a", () => { it(satisfies(one, "Same words"), () => {}); });`,
        `describe("b", () => { it(satisfies([one, two], "Same words"), () => {}); });`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => [d.claimId, d.name])).toEqual([
        ["t.one", "a > Same words"],
        ["t.one", "b > Same words"],
        ["t.two", "b > Same words"],
      ]);
    });

    it("tells two calls on one line apart", () => {
      const r = diag([imp, `it(satisfies(other, "t"), () => {}); it(satisfies(other, "t"), () => {});`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toContain(`(at 2:1, 2:38)`);
    });

    it("counts a plain test with the same title, since its result would merge into the declared one", () => {
      const r = diag([imp, `it(satisfies(other, "t"), () => {});`, `it("t", () => {});`]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toEqual([expect.objectContaining({ code: "duplicate-test-title" })]);
    });

    it("ignores plain tests that share a title when none of them declares a claim", () => {
      const r = diag([imp, `it("t", () => {});`, `it("t", () => {});`, `it(satisfies(other, "u"), () => {});`]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.name)).toEqual(["u"]);
    });
  });

  describe("the title form", () => {
    it("generates the title from the claim descriptions, joined with and", () => {
      const r = diag([
        `import { other, successfulPayment } from "./x.claim.ts";`,
        `describe("g", () => { it(satisfies([other, successfulPayment]), () => {}); });`,
      ]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.name)).toEqual([
        "g > Something else holds and a payment succeeds",
        "g > Something else holds and a payment succeeds",
      ]);
    });

    it("takes a given title as written, from a string or a template literal", () => {
      const r = diag([imp, 'it(satisfies(other, "a"), () => {});', "it(satisfies(other, `b`), () => {});"]);
      expect(r.diagnostics).toEqual([]);
      expect(r.declarations.map((d) => d.name)).toEqual(["a", "b"]);
    });

    it.each([
      ["a title that is not a literal", `it(satisfies(other, name), () => {});`, /non-empty string literal/],
      ["an empty title", `it(satisfies(other, ""), () => {});`, /non-empty string literal/],
      ["a third argument", `it(satisfies(other, "a", "b"), () => {});`, /optional title/],
      ["an empty list", `it(satisfies([]), () => {});`, /at least one claim/],
      ["a test function as the title", `it(satisfies(other, () => {}), () => {});`, /does not wrap a test function/],
      ["the removed wrapper form", `it("t", satisfies(other, () => {}));`, /does not wrap a test function/],
    ])("rejects %s", (_name, body, message) => {
      const r = diag([imp, body]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(message);
    });

    it.each([
      ["it.each", `it.each([1, 2])(satisfies(other), () => {});`],
      ["test.for", `test.for([1, 2])(satisfies(other), () => {});`],
      ["describe", `describe(satisfies(other), () => {});`],
      ["a variable", `const title = satisfies(other);\nit(title, () => {});`],
    ])("reports satisfies() used with %s, since it is only supported as a test title", (_name, body) => {
      const r = diag([imp, body]);
      expect(r.declarations).toEqual([]);
      expect(r.diagnostics).toHaveLength(1);
      expect(r.diagnostics[0]?.message).toMatch(/only supported as the title of it\(\.\.\.\) or test\(\.\.\.\)/);
    });

    it("ignores a plain test whose title does not resolve", () => {
      expect(diag([imp, "it(name, () => {});"])).toEqual({ declarations: [], diagnostics: [] });
    });
  });
});
