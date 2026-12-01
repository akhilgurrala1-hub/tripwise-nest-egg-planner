import { createHmac } from "node:crypto";

/**
 * Limits on the features that spend a shared allowance (Gemini's free quota, SerpApi
 * searches). Sign-up is instant, so without limits one person (or many quick accounts)
 * could use it all up. Two layers:
 * - Memory: a sliding window per account in this server instance. Instant and free, so
 *   a runaway loop never reaches the database.
 * - Database (`count_usage`, migration 0008): atomic counters shared by every instance, per
 *   account, per network and for the whole app, with a kill switch per feature. One network,
 *   or all accounts under a day old together, can use at most half of the app's allowance. If it can't be reached
 *   the memory limit still applies, so an outage never takes a feature down by itself.
 */

export interface Limit {
  max: number;
  windowMs: number;
}

const HOUR = 60 * 60 * 1000;

export const LIMITS = {
  /** Generating or refining a day-by-day plan (a long trip is planned in parts, each counts) */
  aiPlan: { max: 60, windowMs: HOUR },
  /** Turns with the trip assistant */
  aiChat: { max: 80, windowMs: HOUR },
  /** Live flight, hotel and gas prices (SerpApi, EIA) */
  prices: { max: 20, windowMs: HOUR },
  /** "Test connection" for the price keys */
  keyTest: { max: 10, windowMs: HOUR },
  /** Contact page messages, per visitor (memory only: no account to count against) */
  contact: { max: 5, windowMs: HOUR },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;

const MAX_TRACKED = 5000;

export function rateLimiter(now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return {
    /**
     * Count one use. Returns null when it's allowed, or a plain-language message
     * saying when to try again.
     */
    take(user: string, name: LimitName, limit: Limit = LIMITS[name]): string | null {
      const key = `${name}:${user}`;
      const t = now();
      const recent = (hits.get(key) ?? []).filter((at) => t - at < limit.windowMs);
      if (recent.length >= limit.max) {
        hits.set(key, recent);
        const minutes = Math.max(1, Math.ceil((recent[0]! + limit.windowMs - t) / 60_000));
        return `You've used this a lot in the last hour. Try again in about ${minutes} minute${minutes === 1 ? "" : "s"}.`;
      }
      recent.push(t);
      hits.delete(key);
      // Oldest accounts go first so memory stays bounded.
      while (hits.size >= MAX_TRACKED) hits.delete(hits.keys().next().value!);
      hits.set(key, recent);
      return null;
    },
  };
}

const shared = rateLimiter();

/** Count a use in this server's memory only, for visitors without an account. */
export const takeLocal = (visitor: string, name: LimitName) => shared.take(visitor, name);

/** What each answer from `take_usage` means for the traveler. */
export function usageMessage(reason: string): string | null {
  switch (reason) {
    case "user_hour":
      return "You've used this a lot in the last hour. Try again in about an hour.";
    case "user_day":
      return "You've reached today's limit for this. It resets at midnight UTC.";
    case "user_month":
      return "You've reached this month's limit for this. Everything else keeps working.";
    case "network_day":
      return "People on your network have used a lot of this today. It resets at midnight UTC; everything else keeps working.";
    case "network_month":
      return "People on your network have used a lot of this this month. Everything else keeps working.";
    case "new_day":
    case "new_month":
      return "Today's allowance for new accounts is used up. Try again tomorrow; everything else keeps working.";
    case "app_day":
      return "Waypoint has used up today's shared allowance for this. It resets at midnight UTC; everything else keeps working.";
    case "app_month":
      return "Waypoint has used up this month's shared allowance for this. Everything else keeps working.";
    case "off":
      return "This is switched off right now. Everything else keeps working.";
    default:
      return null;
  }
}

/** One household or office: an IPv4 address, or the /64 an IPv6 address belongs to. */
export function networkOf(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.split("::");
  const a = head ? head.split(":") : [];
  const b = tail ? tail.split(":") : [];
  const all =
    tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  return all
    .slice(0, 4)
    .map((g) => parseInt(g || "0", 16).toString(16))
    .join(":");
}

/** A keyed, one-way hash of the visitor's network: the address itself is never stored. */
export function networkHash(ip: string | null, secret: string | undefined): string | null {
  if (!ip || !secret) return null;
  return createHmac("sha256", secret).update(networkOf(ip)).digest("hex").slice(0, 24);
}

export type CountUsage = (
  userId: string,
  name: LimitName,
  units: number,
) => Promise<{ data: string | null; error: { message: string } | null }>;

/** Counted with the service role, so a browser can't call it to burn the allowance. */
const countInDatabase: CountUsage = async (userId, name, units) => {
  const [{ getRequest }, { supabaseAdmin }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("@/integrations/supabase/client.server"),
  ]);
  // Vercel sets x-real-ip itself; a client can't choose it.
  const network = networkHash(
    getRequest()?.headers.get("x-real-ip") ?? null,
    process.env["SUPABASE_SERVICE_ROLE_KEY"],
  );
  return supabaseAdmin.rpc("count_usage", {
    p_user: userId,
    p_network: network,
    p_feature: name,
    p_units: units,
  });
};

/** Count a use of `name` by this account; a message when over any limit, else null. */
export async function takeRate(
  caller: { userId: string },
  name: LimitName,
  units = 1,
  memory = shared,
  count: CountUsage = countInDatabase,
): Promise<string | null> {
  const local = memory.take(caller.userId, name);
  if (local) return local;
  try {
    const { data, error } = await count(caller.userId, name, units);
    if (error) {
      console.error(`count_usage(${name}) failed:`, error.message);
      return null;
    }
    const message = usageMessage(data ?? "ok");
    if (message) console.warn(`usage limit: ${name} ${data}`);
    return message;
  } catch (err) {
    console.error(`count_usage(${name}) unreachable:`, (err as Error)?.message);
    return null;
  }
}
