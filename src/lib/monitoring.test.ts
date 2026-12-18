import { describe, expect, it } from "vitest";
import { isClarityPage } from "./monitoring";

describe("isClarityPage", () => {
  it("allows only the public marketing pages", () => {
    for (const p of ["/", "/features", "/pricing/", "/contact", "/privacy"]) expect(isClarityPage(p)).toBe(true);
    for (const p of ["/today", "/plan", "/welcome", "/settings", "/sign-in/x", "/quran/1", "/admin"]) expect(isClarityPage(p)).toBe(false);
  });
});
