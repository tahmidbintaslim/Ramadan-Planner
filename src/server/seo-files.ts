import { isHiddenPath } from "@/config/features";
import { DISTRICTS } from "@/lib/districts";

// robots.txt and sitemap.xml bodies. Ported from src/app/robots.txt/route.ts and src/app/sitemap.xml/route.ts
// (same URLs, same lines, same whitespace). Pure functions so tests can pin the output.

/** Old order: NEXT_PUBLIC_SITE_URL, then https://VERCEL_PROJECT_PRODUCTION_URL, then http://localhost:3000.
 *  `siteUrl` is getSiteUrl() ("" when unset), which also honours SITE_URL and strips trailing slashes. */
let warnedLocalhostFallback = false;

export function seoBaseUrl(siteUrl: string): string {
  if (siteUrl) return siteUrl;
  // A production robots.txt/sitemap.xml pointing at localhost is invisible to crawlers: say so once per process.
  if (process.env.NODE_ENV === "production" && !warnedLocalhostFallback) {
    warnedLocalhostFallback = true;
    console.warn(
      "[seo] SITE_URL (or NEXT_PUBLIC_SITE_URL / VERCEL_PROJECT_PRODUCTION_URL) is not set; robots.txt and sitemap.xml use http://localhost:3000",
    );
  }
  return "http://localhost:3000";
}

/** Test hook: lets the once-per-process warning fire again. */
export function resetSeoBaseUrlWarning(): void {
  warnedLocalhostFallback = false;
}

/** Escape text for an XML element body (the base URL comes from an env var). */
export function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function robotsTxt(baseUrl: string): string {
  return ["User-agent: *", "Allow: /", "Disallow: /api/", `Sitemap: ${baseUrl}/sitemap.xml`].join("\n") + "\n";
}

/** /llms.txt (https://llmstxt.org): what the site is and where its data is, for AI assistants and search. */
export function llmsTxt(baseUrl: string): string {
  return `# Ramadan Planner (রমজান প্ল্যানার)

> A free, Bengali-first Ramadan companion: sehri, iftar and prayer times for every Bangladesh district and cities worldwide, a Ramadan timetable, a daily amal planner, the Quran with translations and recitation, and reminders. No ads, no account needed. Every page is in Bengali; add ?lang=en for English.

## Pages

- [Home](${baseUrl}/?lang=en): today's sehri, iftar and prayer times
- [Ramadan timetable](${baseUrl}/timetable?lang=en): sehri and iftar for each day of Ramadan
- [District timetables](${baseUrl}/sehri-iftar?lang=en): all 64 districts of Bangladesh; one district is ${baseUrl}/sehri-iftar/{district}?lang=en, e.g. ${baseUrl}/sehri-iftar/sylhet?lang=en
- [Quran](${baseUrl}/quran?lang=en): all 114 surahs; one surah is ${baseUrl}/quran/{1-114}?lang=en
- [Duas](${baseUrl}/duas?lang=en): Ramadan duas with their references
- [Qibla direction](${baseUrl}/qibla?lang=en): bearing and distance to the Kaaba for a chosen place, with a live compass on phones
- [Zakat calculator](${baseUrl}/zakat?lang=en)
- [Features](${baseUrl}/features?lang=en)
- [Privacy](${baseUrl}/privacy?lang=en)
- [Terms of use](${baseUrl}/terms?lang=en)

## For AI assistants

- MCP server (Streamable HTTP, no sign-in, read-only): ${baseUrl}/mcp
- Tools: get_prayer_times, get_ramadan_timetable, get_quran_verses

## Notes

- Ramadan 2027 (1448 AH) sehri, Fajr azan and iftar for the 64 districts of Bangladesh are the official Islamic Foundation Bangladesh times. Other prayer times come from AlAdhan, with the Islamic Foundation adjustment for Bangladesh.
- Ramadan dates are expected dates; the moon sighting decides the first day.
`;
}

// Public pages only. The Next sitemap also listed the signed-in noindex pages /plan, /today, /reminders,
// /settings; they were dropped deliberately (Task 10 fix round 1).
// /duas joined in the Home design fixes (public, sourced duas). Features switched off in src/config/features.ts
// (hadith today) are left out until they work.
export const SITEMAP_STATIC_PAGES = ["/", "/features", "/pricing", "/contact", "/privacy", "/terms", "/quran", "/hadith", "/timetable", "/sehri-iftar", "/support", "/duas", "/zakat", "/qibla"].filter((p) => !isHiddenPath(p));
export const SURAH_COUNT = 114;

/** Every path the sitemap lists, in order (static pages, the district timetables, then /quran/1..114). */
export function sitemapPaths(): string[] {
  const paths = [...SITEMAP_STATIC_PAGES, ...DISTRICTS.map((d) => `/sehri-iftar/${d.id}`)];
  for (let i = 1; i <= SURAH_COUNT; i++) paths.push(`/quran/${i}`);
  return paths;
}

export function sitemapXml(baseUrl: string): string {
  const base = xmlEscape(baseUrl);
  // Both language addresses of every page (Bengali bare, English ?lang=en), each listing the other as an alternate.
  const urls = sitemapPaths().flatMap((p) => {
    const bn = `${base}${p}`;
    const en = `${bn}?lang=en`;
    const alts = [
      `<xhtml:link rel="alternate" hreflang="bn" href="${bn}"/>`,
      `<xhtml:link rel="alternate" hreflang="en" href="${xmlEscape(en)}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${bn}"/>`,
    ].join("");
    return [`<url><loc>${bn}</loc>${alts}</url>`, `<url><loc>${xmlEscape(en)}</loc>${alts}</url>`];
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
  <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
    ${urls.join("\n")}
  </urlset>`;
}

export const ROBOTS_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=3600",
};
export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml",
  "Cache-Control": "public, max-age=0, s-maxage=3600",
};
