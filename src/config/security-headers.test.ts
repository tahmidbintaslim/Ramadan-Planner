import { describe, expect, it } from "vitest";
import vercelConfig from "../../vercel.json" with { type: "json" };
import { securityHeaders } from "./security-headers";

const headers = securityHeaders();
const csp = headers["Content-Security-Policy-Report-Only"];
const directive = (name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `))
    ?.split(/\s+/)
    .slice(1) ?? [];

describe("security headers (vercel.json, copied into the Node build)", () => {
  it("sets the baseline headers", () => {
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe("geolocation=(self), camera=(), microphone=()");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Strict-Transport-Security"]).toContain("includeSubDomains");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
  });

  it("ships the CSP as Report-Only (it cannot break production yet)", () => {
    expect(headers).not.toHaveProperty("Content-Security-Policy");
    expect(csp).toBeTruthy();
    expect(csp).not.toContain("upgrade-insecure-requests"); // ignored (with a warning) in Report-Only
  });

  it("allows what the app loads: Clerk, Vercel and Cloudflare analytics, Quran audio, Stripe Checkout, self-hosted fonts", () => {
    expect(directive("default-src")).toEqual(["'self'"]);
    for (const host of ["https://*.clerk.accounts.dev", "https://clerk.ramadan.tahmid.space"]) {
      expect(directive("script-src")).toContain(host);
      expect(directive("connect-src")).toContain(host);
    }
    // The location picker's worldwide city search calls Open-Meteo geocoding from the browser.
    expect(directive("connect-src")).toContain("https://geocoding-api.open-meteo.com");
    // /ask calls the Peace AI search edge function from the browser.
    expect(directive("connect-src")).toContain("https://nbsbfhtsnitkchclxlwx.supabase.co");
    expect(directive("img-src")).toContain("https://img.clerk.com");
    expect(directive("script-src")).toEqual(expect.arrayContaining(["'self'", "https://va.vercel-scripts.com", "https://js.stripe.com"]));
    // Cloudflare Web Analytics: the beacon script and the endpoint it reports to.
    expect(directive("script-src")).toContain("https://static.cloudflareinsights.com");
    expect(directive("connect-src")).toContain("https://cloudflareinsights.com");
    // Sentry (errors) and Microsoft Clarity (tag script, uploads, pixel), both loaded by src/lib/monitoring.ts.
    expect(directive("connect-src")).toEqual(expect.arrayContaining(["https://*.ingest.us.sentry.io", "https://*.clarity.ms"]));
    expect(directive("script-src")).toContain("https://*.clarity.ms");
    expect(directive("img-src")).toContain("https://*.clarity.ms");
    expect(directive("frame-src")).toEqual(expect.arrayContaining(["https://checkout.stripe.com", "https://js.stripe.com"]));
    expect(directive("media-src")).toEqual(
      expect.arrayContaining(["https://*.mp3quran.net", "https://everyayah.com", "https://the-quran-project.github.io", "https://raw.githubusercontent.com"]),
    );
    expect(directive("font-src")).toEqual(["'self'", "data:"]);
    expect(directive("frame-ancestors")).toEqual(["'none'"]);
    expect(directive("object-src")).toEqual(["'none'"]);
  });

  it("never allows inline or eval scripts wholesale (static inline scripts are pinned by hash)", () => {
    const scriptSrc = directive("script-src");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc.filter((s) => s.startsWith("'sha256-")).length).toBeGreaterThanOrEqual(3);
  });

  it("redirects only the old production hosts to the canonical host (308), never preview hosts", () => {
    const hosts = vercelConfig.redirects.map((r: { has: { value: string }[] }) => r.has);
    expect(hosts).toEqual([
      [{ type: "host", value: "ramadan-planner-puce\\.vercel\\.app" }],
      // The pre-2026-12 canonical host (ramadanplanner.tahmid.space).
      [{ type: "host", value: "ramadanplanner\\.tahmid\\.space" }],
    ]);
    for (const rule of vercelConfig.redirects) {
      expect(rule.permanent).toBe(true);
      expect(rule.destination).toBe("https://ramadan.tahmid.space/$1");
      // The cron entry point is not redirected (Vercel Cron and pg_cron's net.http_get do not follow redirects).
      const source = new RegExp(`^${rule.source}$`);
      expect(source.test("/today")).toBe(true);
      expect(source.test("/api/push/dispatch")).toBe(false);
    }
  });
});
