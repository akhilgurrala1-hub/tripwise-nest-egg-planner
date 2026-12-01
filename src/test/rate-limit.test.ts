import { describe, expect, it } from "vitest";

import { LIMITS, rateLimiter, takeRate, usageMessage } from "@/lib/rate-limit.server";

describe("per-account limits on paid features", () => {
  it("allows normal use, then says when to try again", () => {
    let t = 0;
    const rl = rateLimiter(() => t);
    const limit = { max: 3, windowMs: 60 * 60 * 1000 };
    expect([1, 2, 3].map(() => rl.take("u1", "aiPlan", limit))).toEqual([null, null, null]);
    t = 20 * 60 * 1000;
    expect(rl.take("u1", "aiPlan", limit)).toBe(
      "You've used this a lot in the last hour. Try again in about 40 minutes.",
    );
    // An hour after the first use, there's room again.
    t = 60 * 60 * 1000 + 1;
    expect(rl.take("u1", "aiPlan", limit)).toBeNull();
  });

  it("counts each account and each feature separately", () => {
    const rl = rateLimiter(() => 0);
    const limit = { max: 1, windowMs: 1000 };
    expect(rl.take("u1", "aiPlan", limit)).toBeNull();
    expect(rl.take("u1", "aiPlan", limit)).not.toBeNull();
    expect(rl.take("u2", "aiPlan", limit)).toBeNull();
    expect(rl.take("u1", "prices", limit)).toBeNull();
  });

  it("is generous enough for a real planning session", () => {
    expect(LIMITS.aiChat.max).toBeGreaterThanOrEqual(40);
    expect(LIMITS.aiPlan.max).toBeGreaterThanOrEqual(10);
    expect(LIMITS.prices.max).toBeGreaterThanOrEqual(10);
  });
});

describe("durable limits (database)", () => {
  const caller = (answer: { data: string | null; error: { message: string } | null } | Error) => ({
    userId: "u1",
    supabase: {
      rpc: async () => {
        if (answer instanceof Error) throw answer;
        return answer;
      },
    },
  });

  it("stops at every limit and the kill switch, in plain words", async () => {
    for (const reason of ["user_hour", "user_day", "app_day", "app_month", "off"]) {
      const got = await takeRate(caller({ data: reason, error: null }), "aiPlan", 1, rateLimiter());
      expect(got).toBe(usageMessage(reason));
      expect(got).toBeTruthy();
    }
    expect(
      await takeRate(caller({ data: "ok", error: null }), "aiPlan", 1, rateLimiter()),
    ).toBeNull();
  });

  it("still limits in memory when the database can't be reached", async () => {
    const memory = rateLimiter(() => 0);
    const down = caller(new Error("down"));
    for (let i = 0; i < LIMITS.keyTest.max; i++)
      expect(await takeRate(down, "keyTest", 1, memory)).toBeNull();
    expect(await takeRate(down, "keyTest", 1, memory)).toContain("Try again");
  });
});
