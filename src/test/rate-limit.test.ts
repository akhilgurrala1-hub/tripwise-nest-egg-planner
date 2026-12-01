import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  LIMITS,
  networkHash,
  networkOf,
  rateLimiter,
  takeRate,
  usageMessage,
  type CountUsage,
} from "@/lib/rate-limit.server";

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
  const answers =
    (a: string | Error): CountUsage =>
    async () => {
      if (a instanceof Error) throw a;
      return { data: a, error: null };
    };
  const me = { userId: "u1" };

  it("stops at every limit the database knows and the kill switch, in plain words", async () => {
    const sql = readFileSync("drizzle/migrations/0008_fair_usage.sql", "utf8");
    const reasons = [...sql.matchAll(/\('((?:user|network|new|app)_\w+)'/g)].map((m) => m[1]!);
    expect(reasons).toHaveLength(9);
    for (const reason of [...reasons, "off"]) {
      const got = await takeRate(me, "aiPlan", 1, rateLimiter(), answers(reason));
      expect(got).toBe(usageMessage(reason));
      expect(got).toBeTruthy();
    }
    expect(await takeRate(me, "aiPlan", 1, rateLimiter(), answers("ok"))).toBeNull();
  });

  it("still limits in memory when the database can't be reached", async () => {
    const memory = rateLimiter(() => 0);
    const down = answers(new Error("down"));
    for (let i = 0; i < LIMITS.keyTest.max; i++)
      expect(await takeRate(me, "keyTest", 1, memory, down)).toBeNull();
    expect(await takeRate(me, "keyTest", 1, memory, down)).toContain("Try again");
  });
});

describe("a visitor's network", () => {
  it("is one IPv4 address, or one IPv6 /64 however it is written", () => {
    expect(networkOf("203.0.113.9")).toBe("203.0.113.9");
    expect(networkOf("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2");
    expect(networkOf("2001:0db8:0001:0002:ffff:1:2:3")).toBe("2001:db8:1:2");
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(networkOf("::1")).toBe("0:0:0:0");
  });

  it("is only ever kept as a keyed hash", () => {
    const h = networkHash("203.0.113.9", "secret")!;
    expect(h).toMatch(/^[0-9a-f]{24}$/);
    expect(networkHash("203.0.113.9", "other")).not.toBe(h);
    expect(networkHash("203.0.113.9", undefined)).toBeNull();
    expect(networkHash(null, "secret")).toBeNull();
  });
});
