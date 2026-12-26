import { afterEach, describe, expect, it, vi } from "vitest";
import { llmsTxt, robotsTxt, seoBaseUrl, sitemapXml, xmlEscape, resetSeoBaseUrlWarning, SITEMAP_HEADERS, SITEMAP_STATIC_PAGES, ROBOTS_HEADERS } from "./seo-files";
import { getSiteUrl } from "./site-url";

// Copy of the logic in the deleted src/app/robots.txt/route.ts and src/app/sitemap.xml/route.ts, with the two
// deliberate changes: `Disallow: /api/` and no /plan /today /reminders /settings (signed-in, noindex).
function oldBase(env: Record<string, string | undefined>) {
  return (
    env.NEXT_PUBLIC_SITE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  );
}
function oldRobots(baseUrl: string) {
  return ["User-agent: *", "Allow: /", "Disallow: /api/", `Sitemap: ${baseUrl}/sitemap.xml`].join("\n") + "\n";
}
afterEach(() => vi.unstubAllEnvs());

describe("robots.txt matches the Next route; the sitemap uses the same base URL", () => {
  it.each([
    ["https://ramadan.example", ""],
    ["", "ramadan-planner.vercel.app"],
    ["", ""],
  ])("same bytes for NEXT_PUBLIC_SITE_URL=%s VERCEL_PROJECT_PRODUCTION_URL=%s", (pub, vercel) => {
    vi.stubEnv("SITE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", pub);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", vercel);
    const base = seoBaseUrl(getSiteUrl());
    const expected = oldBase({ NEXT_PUBLIC_SITE_URL: pub, VERCEL_PROJECT_PRODUCTION_URL: vercel });
    expect(base).toBe(expected);
    expect(robotsTxt(base)).toBe(oldRobots(expected));
    expect(sitemapXml(base)).toContain(`<loc>${expected}/quran/114</loc>`);
  });

  it("SITE_URL wins (canonical URLs use it) and a trailing slash is dropped", () => {
    vi.stubEnv("SITE_URL", "https://site.example/");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://other.example");
    const base = seoBaseUrl(getSiteUrl());
    expect(robotsTxt(base)).toContain("Sitemap: https://site.example/sitemap.xml\n");
    expect(sitemapXml(base)).toContain("<loc>https://site.example/quran/114</loc>");
    expect(sitemapXml(base)).not.toContain("other.example");
  });
});

describe("sitemap content", () => {
  const xml = sitemapXml("https://x.test");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace("https://x.test", ""));

  it("lists the public pages and surahs 1..114 exactly once per language (Bengali bare, English ?lang=en)", () => {
    expect(locs).toHaveLength((13 + 64 + 114) * 2);
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toEqual(
      expect.arrayContaining(["/", "/features", "/pricing", "/contact", "/privacy", "/terms", "/quran", "/timetable", "/sehri-iftar", "/sehri-iftar/sylhet", "/support", "/duas", "/zakat", "/qibla", "/quran/1", "/quran/114", "/zakat?lang=en", "/?lang=en"]),
    );
    expect(locs).not.toContain("/quran/0");
    expect(locs).not.toContain("/quran/115");
  });

  it("never lists API, auth, admin, or other signed-in-only routes", () => {
    const forbidden = ["/api", "/sign-in", "/sign-up", "/signup", "/login", "/forgot", "/admin", "/dashboard", "/books", "/quiz", "/hadith", "/tasbih"];
    for (const f of forbidden) expect(locs.some((l) => l.startsWith(f))).toBe(false);
  });

  it("does not list the signed-in noindex pages /plan /today /reminders /settings", () => {
    for (const p of ["/plan", "/today", "/reminders", "/settings"]) {
      expect(locs).not.toContain(p);
      expect(xml).not.toContain(`x.test${p}<`);
    }
  });

  it("gives every page its bn, en and x-default alternates", () => {
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    expect(xml).toContain(
      '<url><loc>https://x.test/duas</loc><xhtml:link rel="alternate" hreflang="bn" href="https://x.test/duas"/><xhtml:link rel="alternate" hreflang="en" href="https://x.test/duas?lang=en"/><xhtml:link rel="alternate" hreflang="x-default" href="https://x.test/duas"/></url>',
    );
  });

  it("has an XML declaration and urlset namespace", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
  });
});

describe("robots.txt content", () => {
  it("allows the site, disallows /api/ and points at the sitemap", () => {
    const txt = robotsTxt("https://x.test");
    expect(txt).toBe("User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://x.test/sitemap.xml\n");
    expect(txt.split("\n")).toContain("Disallow: /api/");
  });
});

it("serves the right content types and caching", () => {
  expect(ROBOTS_HEADERS["Content-Type"]).toBe("text/plain; charset=utf-8");
  expect(ROBOTS_HEADERS["Cache-Control"]).toBe("public, max-age=0, s-maxage=3600");
  expect(SITEMAP_HEADERS["Content-Type"]).toBe("application/xml");
  expect(SITEMAP_HEADERS["Cache-Control"]).toBe("public, max-age=0, s-maxage=3600");
});

describe("base URL safety", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetSeoBaseUrlWarning();
  });

  it("XML-escapes the base URL inside <loc>", () => {
    expect(xmlEscape(`a&b<c>"d'`)).toBe("a&amp;b&lt;c&gt;&quot;d&apos;");
    const xml = sitemapXml("https://x.test/?a=1&b=<2>");
    expect(xml).toContain("<loc>https://x.test/?a=1&amp;b=&lt;2&gt;/quran</loc>");
    expect(xml).not.toContain("&b=<2>");
  });

  it("warns once in production when falling back to localhost", () => {
    vi.stubEnv("NODE_ENV", "production");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(seoBaseUrl("")).toBe("http://localhost:3000");
    expect(seoBaseUrl("")).toBe("http://localhost:3000");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/SITE_URL/);
  });

  it("does not warn outside production or when a site URL is set", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "development");
    seoBaseUrl("");
    vi.stubEnv("NODE_ENV", "production");
    expect(seoBaseUrl("https://site.example")).toBe("https://site.example");
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("llms.txt", () => {
  it("points assistants at the MCP server and only at pages the sitemap lists", () => {
    const text = llmsTxt("https://x.test");
    expect(text).toContain("https://x.test/mcp");
    const pages = [...text.matchAll(/\]\(https:\/\/x\.test([^?)]+)/g)].map((m) => m[1]);
    expect(pages.length).toBeGreaterThan(5);
    for (const p of pages) expect(SITEMAP_STATIC_PAGES).toContain(p);
  });
});
