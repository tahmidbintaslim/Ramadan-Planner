import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./csp";

const csp = contentSecurityPolicy("abc");
const directive = (name: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.split(" ")
    .slice(1) ?? [];

describe("content security policy", () => {
  it("allows what the app loads: Clerk, Vercel and Cloudflare analytics, Quran audio, Stripe Checkout, self-hosted fonts", () => {
    expect(directive("default-src")).toEqual(["'self'"]);
    for (const host of ["https://*.clerk.accounts.dev", "https://clerk.ramadan.tahmid.space"]) {
      expect(directive("script-src")).toContain(host);
      expect(directive("connect-src")).toContain(host);
    }
    // Clerk Protect: without these, Clerk can refuse every sign-up. Its API is not on port 443, so connect-src needs ":*".
    expect(directive("script-src")).toContain("https://*.protect.clerk.com");
    expect(directive("frame-src")).toContain("https://*.protect.clerk.com");
    expect(directive("connect-src")).toContain("https://*.protect.clerk.com:*");
    // The location picker's worldwide city search calls Open-Meteo geocoding from the browser.
    expect(directive("connect-src")).toContain("https://geocoding-api.open-meteo.com");
    // The Quran search by meaning calls the Peace AI search edge function from the browser.
    expect(directive("connect-src")).toContain("https://nbsbfhtsnitkchclxlwx.supabase.co");
    expect(directive("img-src")).toContain("https://img.clerk.com");
    // The Qibla map.
    expect(directive("img-src")).toContain("https://tile.openstreetmap.org");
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

  it("runs inline scripts only with the request's nonce, and never eval", () => {
    const scriptSrc = directive("script-src");
    expect(scriptSrc).toContain("'nonce-abc'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(directive("base-uri")).toEqual(["'self'"]);
  });
});
