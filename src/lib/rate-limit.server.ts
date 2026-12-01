/**
 * Limits on the features that spend a shared allowance (Gemini's free quota, SerpApi
 * searches). Sign-up is instant, so without limits one person (or many quick accounts)
 * could use it all up. Two layers:
 * - Memory: a sliding window per account in this server instance. Instant and free, so
 *   a runaway loop never reaches the database.
 * - Database (`take_usage`, migration 0005): atomic counters shared by every instance, per
 *   account and for the whole app, with a kill switch per feature. If it can't be reached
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

interface UsageCaller {
  userId: string;
  supabase: {
    rpc(
      fn: "take_usage",
      args: { p_feature: string; p_units: number },
    ): PromiseLike<{ data: string | null; error: { message: string } | null }>;
  };
}

/** Count a use of `name` by this account; a message when over any limit, else null. */
export async function takeRate(
  caller: UsageCaller,
  name: LimitName,
  units = 1,
  memory = shared,
): Promise<string | null> {
  const local = memory.take(caller.userId, name);
  if (local) return local;
  try {
    const { data, error } = await caller.supabase.rpc("take_usage", {
      p_feature: name,
      p_units: units,
    });
    if (error) {
      console.error(`take_usage(${name}) failed:`, error.message);
      return null;
    }
    const message = usageMessage(data ?? "ok");
    if (message) console.warn(`usage limit: ${name} ${data}`);
    return message;
  } catch (err) {
    console.error(`take_usage(${name}) unreachable:`, (err as Error)?.message);
    return null;
  }
}
