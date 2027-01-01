// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const urls = vi.hoisted(() => [] as (string | null)[]);
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => ({ isGuest: true, loading: false }) }));
vi.mock("@/i18n/use-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("@/hooks/use-guest-data", () => ({ useGuestReminderRules: () => ({ data: [] }) }));
vi.mock("@/lib/data-cache", async (original) => ({
  ...(await original<typeof import("@/lib/data-cache")>()),
  useCached: (url: string | null) => (urls.push(url), { data: undefined }),
}));

import { defaultLocation, writeStoredLocation } from "@/lib/user-location";
import { useGuestLocalReminders } from "./use-guest-local-reminders";

beforeEach(() => {
  urls.length = 0;
  localStorage.clear();
  vi.stubGlobal("Notification", { permission: "granted" });
});
afterEach(() => vi.unstubAllGlobals());

describe("useGuestLocalReminders", () => {
  it("asks for no times until a place is chosen: a default city's would ring at the wrong hour", () => {
    renderHook(() => useGuestLocalReminders());
    expect(urls.at(-1)).toBeNull();
  });

  it("follows the chosen place", () => {
    writeStoredLocation(defaultLocation());
    renderHook(() => useGuestLocalReminders());
    expect(urls.at(-1)).toContain("lat=23.81");
  });
});
