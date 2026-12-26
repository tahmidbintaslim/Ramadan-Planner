import { describe, expect, it } from "vitest";
import vercelConfig from "../../vercel.json" with { type: "json" };
import { securityHeaders } from "./security-headers";

const headers = securityHeaders();

describe("security headers (vercel.json, copied into the Node build)", () => {
  it("sets the baseline headers", () => {
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Permissions-Policy"]).toBe("geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), camera=(), microphone=()");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Strict-Transport-Security"]).toContain("includeSubDomains");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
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
