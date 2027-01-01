import { afterEach, describe, expect, it, vi } from "vitest";
import { hijriOffsetWithAdjust } from "./hijri-offsets";
import { fetchPrayerTimes } from "./prayer-times";
import { ramadanStatusFor } from "./ramadan-date";
import { fetchRamadanTimetable } from "./ramadan-timetable";

const timings = { Imsak: "04:00", Fajr: "04:10", Sunrise: "05:30", Dhuhr: "12:00", Asr: "15:30", Maghrib: "18:00", Isha: "19:15" };
// AlAdhan's own Hijri date, a day off on purpose: the app must not show two dates at once.
const answer = { timings, date: { hijri: { day: "20", year: "1448", month: { number: 7, en: "Rajab", ar: "" } }, gregorian: { date: "31-12-2026" } } };

describe("the day's times and the header", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([["IN", "Asia/Kolkata", 22.57, 88.36], ["SA", "Asia/Riyadh", 24.71, 46.68], ["GB", "Europe/London", 51.51, -0.13]])("show the same Hijri date in %s", async (country, tz, lat, lng) => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => Response.json({ code: 200, data: answer })));
    const { hijriDate } = await fetchPrayerTimes(lat, lng, "31-12-2026", tz, "x", { country });
    const status = ramadanStatusFor(country, "2026-12-31", hijriOffsetWithAdjust(country), 0, []);
    expect(Number(hijriDate.day)).toBe(Number(status.hijriDay));
    expect(hijriDate.year).toBe(status.hijriYear);
  });
});

describe("the timetable and the header", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([["GB", "Europe/London", 51.51, -0.13, 29], ["IN", "Asia/Kolkata", 22.57, 88.36, 29]])("count the same Ramadan in %s", async (country, tz, lat, lng, length) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-02-20T12:00:00Z"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const { days } = await fetchRamadanTimetable(lat, lng, tz, "x", { country });
    vi.useRealTimers();
    expect(days).toHaveLength(length);
    const iso = (d: { gregorianDate: string }) => d.gregorianDate.split("-").reverse().join("-");
    const hijri = (date: string) => ramadanStatusFor(country, date, hijriOffsetWithAdjust(country), 0, []);
    for (const row of days) expect([Number(hijri(iso(row)).hijriDay), hijri(iso(row)).hijriMonth]).toEqual([row.day, 9]);
    // The day after the last fast is Eid in the header too.
    const next = new Date(Date.parse(iso(days[length - 1])) + 86_400_000).toISOString().slice(0, 10);
    expect(hijri(next).hijriMonth).toBe(10);
  });
});
