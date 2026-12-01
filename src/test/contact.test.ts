import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTACT_TOPICS, contactSchema } from "@/lib/contact";
import { rateLimiter } from "@/lib/rate-limit.server";

const good = {
  topic: "problem",
  name: "",
  email: "a@b.co",
  message: "The map is blank.",
  website: "",
};

describe("contact messages", () => {
  it("accepts a real message and refuses a bad one", () => {
    expect(contactSchema.safeParse(good).success).toBe(true);
    for (const bad of [
      { email: "nope" },
      { message: "   short   " },
      { message: "x".repeat(4001) },
      { name: "x".repeat(101) },
      { topic: "spam" },
    ])
      expect(contactSchema.safeParse({ ...good, ...bad }).success).toBe(false);
  });

  it("offers exactly the topics the database accepts", () => {
    const sql = readFileSync("drizzle/migrations/0007_contact_messages.sql", "utf8");
    const allowed = sql.match(/topic IN \(([^)]*)\)/)![1]!.match(/\w+/g);
    expect(CONTACT_TOPICS.map((t) => t.id)).toEqual(allowed);
  });

  it("stops one visitor after 5 messages an hour, not everyone", () => {
    const r = rateLimiter(() => 0);
    for (let i = 0; i < 5; i++) expect(r.take("a", "contact")).toBeNull();
    expect(r.take("a", "contact")).toMatch(/Try again/);
    expect(r.take("b", "contact")).toBeNull();
  });
});
