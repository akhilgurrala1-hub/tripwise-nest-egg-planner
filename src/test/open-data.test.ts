import { describe, expect, it, vi } from "vitest";

import { fetchRestaurants, OVERPASS_URLS } from "@/lib/live/open-data";

describe("thumbAt only asks Wikimedia for widths it serves", () => {
  const url =
    "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Rainy_Blue_Ridge-27527.jpg/960px-Rainy_Blue_Ridge-27527.jpg";
  it("rounds any request up to a standard width", async () => {
    const { thumbAt } = await import("@/lib/live/open-data");
    expect(thumbAt(url, 400)).toContain("/500px-");
    expect(thumbAt(url, 560)).toContain("/960px-");
    expect(thumbAt(url, 500)).toContain("/500px-");
    expect(thumbAt(url, 5000)).toContain("/1920px-");
    expect(thumbAt(url, 100)).toContain("/250px-");
  });
});

describe("a restaurant server that hangs", () => {
  it("is given up on and the next one is asked", async () => {
    const quick = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const c = new AbortController();
      setTimeout(() => c.abort(new DOMException("slow", "TimeoutError")), 10);
      return c.signal;
    });
    const asked: string[] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      asked.push(url);
      if (asked.length > 1) return Promise.resolve(new Response(JSON.stringify({ elements: [] })));
      return new Promise((_, reject) =>
        init.signal!.addEventListener("abort", () => reject(init.signal!.reason as Error)),
      );
    });
    await expect(fetchRestaurants({ lat: 41.9, lon: 12.5 }, "Rome")).resolves.toEqual([]);
    expect(asked).toEqual(OVERPASS_URLS);
    quick.mockRestore();
    vi.unstubAllGlobals();
  });
});
