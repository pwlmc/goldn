import { describe, expect, it } from "vitest";
import { satisfies } from "./satisfies.ts";
import type { Claim } from "@goldn/core";

const mk = (id: string): Claim => ({ id, description: "d" }) as unknown as Claim;
const ab = mk("a.b");
const cd = mk("c.d");

type Ctx = { task: { meta: Record<string, unknown> } };
const mkCtx = (): Ctx => ({ task: { meta: {} } });

describe("satisfies validation", () => {
  it("rejects empty lists", () => {
    expect(() => satisfies([], () => 1)).toThrow(/no claim ids/);
  });
  it("lists every problem in one error", () => {
    expect(() => satisfies([mk("Bad"), ab, ab], () => 1)).toThrow(/malformed claim id "Bad".*duplicate claim id "a.b"/);
  });
  it("accepts a claim handle and an array of handles", async () => {
    const ctx = mkCtx();
    await satisfies(ab, () => 1)(ctx);
    expect(ctx.task.meta.goldn).toMatchObject({ claims: ["a.b"] });
    const ctx2 = mkCtx();
    await satisfies([ab, cd], () => 1)(ctx2);
    expect(ctx2.task.meta.goldn).toMatchObject({ claims: ["a.b", "c.d"] });
  });
  it("rejects string ids at runtime, reporting all problems together", () => {
    expect(() => satisfies("a.b" as never, () => 1)).toThrow(/claim reference must be a claim handle, got string "a\.b"/);
    expect(() => satisfies([ab, "c.d", 5, null] as never, () => 1)).toThrow(
      /got string "c\.d"; claim reference must be a claim handle, got number; claim reference must be a claim handle, got null/,
    );
    expect(() => satisfies(["x.y", mk("Bad")] as never, () => 1)).toThrow(/got string "x\.y"; malformed claim id "Bad"/);
  });
});

describe("satisfies wrapper", () => {
  it("passes through return values", async () => {
    expect(await satisfies(ab, (n: number) => n + 1)(1)).toBe(2);
  });
  it("passes through thrown errors and still publishes claim ids", async () => {
    const ctx = mkCtx();
    const boom = new Error("boom");
    await expect(
      satisfies(ab, (_: Ctx) => {
        throw boom;
      })(ctx),
    ).rejects.toBe(boom);
    expect(ctx.task.meta.goldn).toEqual({ claims: ["a.b"] });
  });
  it("works without a task on ctx", async () => {
    expect(await satisfies(ab, () => "ok")({})).toBe("ok");
  });
});
