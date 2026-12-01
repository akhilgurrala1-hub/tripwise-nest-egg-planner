/**
 * The design system's rules, enforced: every component sticks to the type scale,
 * the 8px grid, springs for motion and the materials, so the app keeps feeling
 * like one product as it grows. When a rule fails, use the token named in the
 * message (see the "Design system" notes in AGENTS.md).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

import { springEasing, SPRINGS } from "@/lib/spring";

const SRC = join(__dirname, "..");

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "test") files(p, out);
    } else if (p.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const SOURCES = files(SRC).map((p) => ({ path: relative(SRC, p), text: readFileSync(p, "utf8") }));

/** Every place a pattern appears, as "file: match". */
function find(re: RegExp, allow: (path: string) => boolean = () => false): string[] {
  const out: string[] = [];
  for (const f of SOURCES) {
    if (allow(f.path)) continue;
    for (const m of f.text.matchAll(re)) out.push(`${f.path}: ${m[0]}`);
  }
  return out;
}

describe("type", () => {
  it("uses the 9-level scale, never one-off sizes (text-display … text-micro)", () => {
    expect(find(/\btext-\[\d+(?:\.\d+)?(?:px|rem|em)\]/g)).toEqual([]);
  });

  it("takes letter-spacing from the scale, not by hand", () => {
    expect(find(/\btracking-\[[^\]]+\]|\btracking-(?:tight|tighter)\b/g)).toEqual([]);
  });

  it("keeps monospace for codes people copy (keys, confirmation numbers)", () => {
    expect(
      find(/\bfont-mono\b/g, (p) => p.endsWith("PriceKeyCheck.tsx") || p.endsWith("book.tsx")),
    ).toEqual([]);
  });
});

describe("space", () => {
  it("sits on the 8px grid (4px only for small details)", () => {
    const off =
      /(?<![\w[\]/.-])-?(?:[a-z-]+:)*(?:p|px|py|pt|pb|pl|pr|ps|pe|m|mx|my|mt|mb|ml|mr|ms|me|gap|gap-x|gap-y|space-x|space-y)-(?:0\.5|1\.5|2\.5|3\.5|3|5|7|9|11|13|15)(?![\w.])/g;
    expect(find(off)).toEqual([]);
  });

  it("uses spacing tokens, not arbitrary pixels", () => {
    expect(
      find(
        /(?<![\w-])-?(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|space-y|space-x)-\[(?!1px\])[^\]]+\]/g,
      ),
    ).toEqual([]);
  });
});

describe("motion", () => {
  it("moves on springs: no hand-tuned bezier curves in components", () => {
    expect(find(/cubic-bezier\(|ease-\[[^\]]+\]/g)).toEqual([]);
  });

  it("responds to touch, not hover: cards press, they don't float up", () => {
    expect(find(/\bhover:-?translate-[xy]-[\w.]+/g)).toEqual([]);
  });

  it("the CSS springs match the physics", () => {
    // Compare without layout whitespace (Prettier wraps the long easings).
    const flat = (t: string) =>
      t
        .replace(/\s+/g, " ")
        .replace(/\(\s+/g, "(")
        .replace(/,?\s*\)/g, ")");
    const css = flat(readFileSync(join(SRC, "styles.css"), "utf8"));
    for (const name of ["snappy", "smooth", "bouncy", "press"] as const) {
      const { easing } = springEasing(SPRINGS[name], name === "bouncy" ? 36 : 24);
      expect(css, `--ease-spring-${name} is out of date with SPRINGS.${name}`).toContain(
        flat(`--ease-spring-${name}: ${easing};`),
      );
    }
  });
});

describe("surfaces", () => {
  it("has no decorative gradients (photo scrims excepted)", () => {
    expect(find(/\bbg-gradient-to-\w+|\bbg-linear-to-\w+|linear-gradient\(/g)).toEqual([]);
  });

  it("buttons and fields share one 8px corner; nothing is a pill", () => {
    const ui = (f: string) => SOURCES.find((x) => x.path.endsWith(`components/ui/${f}.tsx`))!.text;
    expect(ui("button")).toMatch(/\brounded-lg\b/);
    expect(ui("button")).not.toMatch(/\brounded-full\b/);
    // rounded-full is left for dots, bars, knobs and map pins, never for something with text padding.
    expect(find(/rounded-full[^"]*\bpx-[2-9]|\bpx-[2-9][^"]*rounded-full/g)).toEqual([]);
  });

  it("rounds corners from the four-radius scale only, never by hand", () => {
    expect(find(/\brounded(?:-[a-z]{1,2})?-\[(?!inherit\])[^\]]+\]/g)).toEqual([]);
  });

  it("fields share one shape: text inputs, text areas and selects", () => {
    const ui = join(SRC, "components", "ui");
    const fields = ["input", "textarea", "select"].filter((f) =>
      readdirSync(ui).includes(`${f}.tsx`),
    );
    expect(fields).toContain("input");
    for (const f of fields) {
      const src = readFileSync(join(ui, `${f}.tsx`), "utf8");
      expect(src, `${f}.tsx`).toMatch(/rounded-lg border border-input bg-card/);
      expect(src, `${f}.tsx`).not.toMatch(/\bshadow-sm\b/);
    }
  });

  it("floating menus use the floating material", () => {
    expect(find(/rounded-md border bg-popover/g)).toEqual([]);
  });

  it("no glass: bars and menus are solid", () => {
    expect(find(/\bbackdrop-blur|\bmaterial-|\bglass\b/g)).toEqual([]);
    expect(readFileSync(join(SRC, "styles.css"), "utf8")).not.toMatch(
      /backdrop-filter|backdrop-blur/,
    );
  });

  it("increased contrast gets darker text and defined edges", () => {
    const css = readFileSync(join(SRC, "styles.css"), "utf8");
    expect(css).toMatch(
      /prefers-contrast: more[\s\S]{0,200}--muted-foreground[\s\S]{0,120}--border/,
    );
  });

  it("text and control colors meet WCAG AA in both themes", () => {
    const css = readFileSync(join(SRC, "styles.css"), "utf8");
    const block = (from: string, end = "\n}\n") => {
      const at = css.indexOf(from);
      expect(at).toBeGreaterThan(-1);
      return css.slice(at, css.indexOf(end, at));
    };
    const light = block(":root {\n  --radius: 8px");
    const dark = block("@media not print {\n  .dark {\n    color-scheme: dark", "\n  }\n");
    const read = (theme: string, name: string) =>
      (theme.match(new RegExp(`--${name}: (#[0-9a-f]{6});`)) ??
        light.match(new RegExp(`--${name}: (#[0-9a-f]{6});`)))![1]!;
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [
        number,
        number,
        number,
      ];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
      return (x + 0.05) / (y + 0.05);
    };
    for (const t of [light, dark]) {
      for (const surface of ["background", "card", "popover", "secondary", "accent"])
        for (const text of ["foreground", "muted-foreground", "primary", "destructive", "success"])
          expect(ratio(read(t, text), read(t, surface)), `${text} on ${surface}`).toBeGreaterThan(
            4.5,
          );
      for (const [text, fill] of [
        ["brand-foreground", "brand"],
        ["brand-foreground", "brand-deep"],
        ["destructive-foreground", "destructive"],
        ["ink-foreground", "ink"],
      ] as const)
        expect(ratio(read(t, text), read(t, fill)), `${text} on ${fill}`).toBeGreaterThan(4.5);
      expect(ratio(read(t, "input"), read(t, "card")), "field edge").toBeGreaterThan(3);
    }
  });
});

describe("buttons", () => {
  it("show work in progress: spinner in place of the icon, label kept, pressed once", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { createElement } = await import("react");
    const { Button } = await import("@/components/ui/button");
    const html = renderToStaticMarkup(createElement(Button, { loading: true }, "Save"));
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("data-spinner");
    expect(html).toContain("Save");
    const idle = renderToStaticMarkup(createElement(Button, null, "Save"));
    expect(idle).not.toContain("data-spinner");
    expect(idle).not.toContain("aria-busy");
  });
});

describe("class merging", () => {
  it("keeps a text color next to a type level", async () => {
    const { cn } = await import("@/lib/utils");
    expect(cn("text-go-foreground", "text-headline")).toBe("text-go-foreground text-headline");
    expect(cn("text-body", "text-footnote")).toBe("text-footnote");
    expect(cn("text-sm", "text-caption")).toBe("text-caption");
  });
});

describe("no template tells", () => {
  it("headlines are one plain color: no accent-colored last word", () => {
    expect(find(/<em className="[^"]*\btext-primary\b[^"]*">/g)).toEqual([]);
    const css = readFileSync(join(SRC, "styles.css"), "utf8");
    expect(css).toMatch(/title-display[\s\S]{0,400}em\s*\{[^}]*color:\s*inherit/);
  });

  it("blue marks only what you can press or what's selected: no decorative or status blue", () => {
    // Icons and plain text in the accent color read as buttons that aren't there.
    const icon = /<(?!Link\b|Button\b)[A-Z]\w*\s+className="[^"]*\btext-primary(?![\w-])[^"]*"/g;
    const text =
      /<(?:span|p|div|dd|dt|li|h[1-6])\b[^>]*className="[^"]*\btext-primary(?![\w-])[^"]*"/g;
    expect([...find(icon, (p) => p.startsWith("components/ui/")), ...find(text)]).toEqual([]);
  });

  it("no sparkles or magic wands standing in for features", () => {
    expect(
      find(/\b(?:Sparkles?|Wand2?|WandSparkles)\b/g, (p) => p.startsWith("components/ui/")),
    ).toEqual([]);
  });

  it("no coral anywhere: not in tokens, art or data hues", () => {
    const css = readFileSync(join(SRC, "styles.css"), "utf8");
    expect(css).not.toMatch(/coral|sunset/i);
    expect(find(/\b(?:coral|sunset)-|brand-coral|coral-text|#E0501A|#FF6B4A/gi)).toEqual([]);
    // Coral in oklch: a light, saturated orange-red hue.
    for (const m of css.matchAll(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)) {
      const [l, c, h] = [Number(m[1]), Number(m[2]), Number(m[3])];
      expect(l > 0.55 && c > 0.07 && h > 15 && h < 60, m[0]).toBe(false);
    }
  });

  it("photos go through Photo (loading placeholder, fade-in, fallback), never a bare img", () => {
    expect(find(/<img\b/g, (p) => p.endsWith("Photo.tsx"))).toEqual([]);
  });

  it("one self-hosted face with a measured fallback, and no uppercase tracked labels", () => {
    const css = readFileSync(join(SRC, "styles.css"), "utf8");
    const stack = (name: string) => css.match(new RegExp(`--font-${name}:([^;]+);`))?.[1] ?? "";
    expect(stack("sans")).toMatch(/^\s*"Instrument Sans", "Instrument Sans Fallback"/);
    expect(stack("display")).toBe(stack("sans"));
    expect(css).toContain("size-adjust");
    expect(css).not.toMatch(/@fontsource|fraunces|jetbrains|figtree|bricolage/i);
    expect(css.match(/@utility label-mono \{[^}]*\}/)?.[0] ?? "").not.toMatch(/uppercase/);
  });

  it("loads fonts from the app itself: no Google Fonts request", () => {
    const root = readFileSync(join(SRC, "routes", "__root.tsx"), "utf8");
    expect(root).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
  });
});

describe("product-team basics", () => {
  const ROUTES = join(SRC, "routes");
  const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");

  it("every page has its own title and description", () => {
    const pages = [
      ...readdirSync(ROUTES).map((f) => join(ROUTES, f)),
      ...readdirSync(join(ROUTES, "_authenticated")).map((f) => join(ROUTES, "_authenticated", f)),
    ].filter((f) => f.endsWith(".tsx") && !/__root|route\.tsx$/.test(f));
    const missing = pages.filter((f) => {
      const src = readFileSync(f, "utf8");
      return !/title: "/.test(src) || !/name: "description"/.test(src);
    });
    expect(missing.map((f) => relative(SRC, f))).toEqual([]);
  });

  it("has a Privacy Policy and Terms, linked from the footer and the sign-up form", () => {
    expect(read("routes", "privacy.tsx")).toContain("Privacy Policy");
    expect(read("routes", "terms.tsx")).toContain("Terms of Service");
    const shell = read("components", "app", "AppShell.tsx");
    expect(shell).toContain('to="/privacy"');
    expect(shell).toContain('to="/terms"');
    const auth = read("routes", "auth.tsx");
    expect(auth).toContain('to="/terms"');
    expect(auth).toContain('to="/privacy"');
  });

  it("no gradient text or glowing orbs; no kicker label stacked above a headline", () => {
    expect(find(/\bbg-clip-text\b|\bblur-3xl\b|radial-gradient\(/g)).toEqual([]);
    // Impeccable's craft floor bans the eyebrow above a heading; mono labels stay for data and group names.
    expect(find(/\beyebrow\b/g)).toEqual([]);
    expect(read("components", "app", "TripHeader.tsx")).not.toMatch(/label-mono/);
  });

  it("motion is authored and safe: nothing moves because the page scrolled, and all of it is off for reduced motion", () => {
    const css = read("styles.css");
    // The taste skill bans scroll-linked reveals: the one scroll-driven thing is the nav's progress line.
    expect(css).not.toMatch(/animation-timeline:\s*view\(/);
    expect(find(/\bparallax\b|useScrollReveal|\breveal\b/g, (p) => p.endsWith(".test.ts"))).toEqual(
      [],
    );
    // Every entrance animation is switched off for reduced motion.
    const rm = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce), print"));
    for (const cls of [".hero-word", ".enter-rise", ".grow-x", ".route-dot"]) {
      expect(rm, cls).toContain(cls);
    }
  });

  it("copy says what the product does, not buzzwords", () => {
    const buzz =
      /\b(?:seamless(?:ly)?|effortless(?:ly)?|unlock|supercharge|revolutioni[sz]e|cutting-edge|next-gen|game-chang\w+|AI-powered|smart budgets?|empower\w*|blazing)\b/gi;
    expect(find(buzz)).toEqual([]);
  });
});
