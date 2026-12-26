import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { homeRequestUrls } from "@/components/today/use-home-timings";
import { timetableUrl } from "@/lib/data-cache";
import { districtById } from "@/lib/districts";
import { PLACE_COOKIE, placeCookieValue } from "@/lib/place-cookie";
import { calcRequestParams, locationFromCity, locationFromDistrict, type StoredLocation } from "@/lib/user-location";
import { SEED_LIMIT_MS, placeSeed } from "./place-seed";

const sylhet = locationFromDistrict(districtById("sylhet")!);
const request = (place: StoredLocation | null, hijri = 0) =>
  new Request("http://localhost/today", {
    headers: place ? { cookie: `a=1; ${PLACE_COOKIE}=${encodeURIComponent(placeCookieValue(place, hijri, "24h")!)}` } : {},
  });

beforeEach(() => {
  // AlAdhan down: the handlers calculate the times themselves.
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("placeSeed", () => {
  it("answers exactly the URLs the browser would request for the cookie's place", async () => {
    // 01:30 in Dhaka on the 26th: the place's date, not the server's.
    const now = new Date(Date.UTC(2026, 11, 25, 19, 30));
    vi.useFakeTimers({ now, toFake: ["Date"] });
    const seed = await placeSeed(request(sylhet, -1), "/today", now);
    const urls = homeRequestUrls("Asia/Dhaka", "2026-12-26", sylhet, calcRequestParams(sylhet, -1));
    expect(Object.keys(seed.answers).sort()).toEqual(Object.values(urls).sort());
    expect(seed.answers[urls.today]).toMatchObject({ timezone: "Asia/Dhaka", prayerTimes: { fajr: expect.any(String) } });
    expect(seed.settings).toMatchObject({ place: { districtId: "sylhet" }, hijriAdjust: -1, clock: "24h" });
  });

  it("has nothing for /today without a cookie, and Dhaka for the homepage and the timetable", async () => {
    expect(await placeSeed(request(null), "/today")).toMatchObject({ settings: null, answers: {} });
    expect(Object.keys((await placeSeed(request(null), "/")).answers)).toHaveLength(3);
    expect(Object.keys((await placeSeed(request(null), "/timetable")).answers)).toEqual([timetableUrl("Asia/Dhaka", null, 0)]);
  });

  it("keeps the source's answers uncorrected under the plain URL when the place has minute corrections", async () => {
    const adjusted = { ...sylhet, adjust: { maghrib: 3 } };
    expect(Object.keys((await placeSeed(request(adjusted), "/timetable")).answers)).toEqual([timetableUrl("Asia/Dhaka", sylhet, 0)]);
    const { answers, settings } = await placeSeed(request(adjusted), "/today");
    expect(Object.keys(answers).filter((url) => url.includes("#"))).toEqual([]);
    expect(settings?.place.adjust).toEqual({ maghrib: 3 });
  });

  it("asks for nothing on the other pages", async () => {
    expect((await placeSeed(request(sylhet), "/quran")).answers).toEqual({});
  });

  it("sends the page without the times when the source is slow", async () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    const city = locationFromCity({ name: "Paris", country_code: "FR", latitude: 48.85, longitude: 2.35, timezone: "Europe/Paris" })!;
    const t0 = Date.now();
    const seed = await placeSeed(request(city), "/today");
    expect(seed.answers).toEqual({});
    expect(seed.settings?.place.label).toBe("Paris");
    expect(Date.now() - t0).toBeLessThan(SEED_LIMIT_MS + 500);
  });
});
