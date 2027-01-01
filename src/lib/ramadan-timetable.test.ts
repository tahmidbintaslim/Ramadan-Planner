import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MoonDecision } from "./moon";

const moon = vi.hoisted(() => ({ decisions: [] as MoonDecision[] }));
vi.mock("./moon-decisions", () => ({ loadMoonDecisions: async (country?: string) => (country === "BD" ? moon.decisions : []) }));

import { fetchPrayerTimes } from "./prayer-times";
import { fetchRamadanTimetable } from "./ramadan-timetable";

/* A stand-in for AlAdhan's /v1/calendar/{year}/{month}: every day of the
   month, with its Umm al-Qura Hijri date. */
function calendarMonth(year: number, month: number) {
  const hijri = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 1, i + 1, 12));
    const parts = Object.fromEntries(hijri.formatToParts(date).map((p) => [p.type, p.value]));
    const dd = String(i + 1).padStart(2, "0");
    const mm = String(month).padStart(2, "0");
    return {
      timings: { Imsak: "04:50 (+06)", Fajr: "05:00 (+06)", Maghrib: "17:55 (+06)" },
      date: {
        hijri: {
          day: parts.day,
          month: { number: Number(parts.month) },
          year: parts.year,
        },
        gregorian: { date: `${dd}-${mm}-${year}`, weekday: { en: "Monday" } },
      },
    };
  });
}

describe("fetchRamadanTimetable", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("returns next year's Ramadan instead of failing outside Ramadan", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-25T06:00:00Z"));
    const requested: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const [, y, m] = /\/calendar\/(\d+)\/(\d+)\?/.exec(url) ?? [];
        requested.push(`${y}-${m}`);
        return new Response(JSON.stringify({ code: 200, data: calendarMonth(+y, +m) }));
      }),
    );

    const timetable = await fetchRamadanTimetable(24.7, 46.7, "Asia/Riyadh", "Riyadh");

    expect(requested).toEqual(["2027-2", "2027-3"]);
    expect(timetable.hijriYear).toBe("1448");
    expect(timetable.days[0]).toMatchObject({ day: 1, gregorianDate: "08-02-2027", sehri: "04:50" });
    expect(timetable.days.map((d) => d.day)).toEqual(
      Array.from({ length: timetable.days.length }, (_, i) => i + 1),
    );
    expect(timetable.days.length).toBeGreaterThanOrEqual(29);
  });
});

describe("fetchRamadanTimetable when AlAdhan is down", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["an HTTP error", async () => new Response("down", { status: 503 })],
    ["a network error", async () => { throw new TypeError("fetch failed"); }],
  ])("calculates the month locally instead of failing on %s", async (_label, impl) => {
    vi.stubGlobal("fetch", vi.fn(impl));
    const timetable = await fetchRamadanTimetable(23.7, 90.3, "Asia/Dhaka", "Dhaka", { country: "BD" });
    expect(timetable.source).toBe("local");
    expect(timetable.days[0]).toMatchObject({ day: 1 });
    expect(timetable.days[0].sehri).toMatch(/^\d{2}:\d{2}$/);
  });
});

describe("the moon in Bangladesh", () => {
  const dhaka = () => fetchRamadanTimetable(23.81, 90.41, "Asia/Dhaka", "Dhaka", { country: "BD" });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-02-08T13:00:00Z"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
  });
  afterEach(() => {
    moon.decisions = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a moved start renumbers the rows; the times stay with their dates", async () => {
    const expected = await dhaka();
    expect(expected).toMatchObject({ source: "ifb", moon: { startISO: "2027-02-09", startConfirmed: false } });
    expect([expected.days.length, expected.days[0].gregorianDate, expected.days[29].gregorianDate]).toEqual([30, "09-02-2027", "10-03-2027"]);

    moon.decisions = [{ year: 1448, startISO: "2027-02-10", startConfirmed: true, days: null }];
    const late = await dhaka();
    expect(late.days[0]).toEqual({ ...expected.days[1], day: 1 });
    expect(late.days.slice(0, 29).map((d) => [d.gregorianDate, d.sehri, d.iftar])).toEqual(
      expected.days.slice(1).map((d) => [d.gregorianDate, d.sehri, d.iftar]),
    );
    // 11 March is not in the official table: calculated, and marked so.
    expect(late.days[29]).toMatchObject({ day: 30, gregorianDate: "11-03-2027", calculated: true });

    moon.decisions = [{ year: 1448, startISO: "2027-02-09", startConfirmed: true, days: 29 }];
    expect((await dhaka()).days).toEqual(expected.days.slice(0, 29));
  });

  it("other countries do not follow it", async () => {
    moon.decisions = [{ year: 1448, startISO: "2027-02-10", startConfirmed: true, days: 29 }];
    const riyadh = await fetchRamadanTimetable(24.71, 46.68, "Asia/Riyadh", "Riyadh", { country: "SA" });
    expect(riyadh.days[0].gregorianDate).toBe("08-02-2027");
    expect(riyadh.moon).toBeUndefined();
  });

  it("the Hijri date of the day's times follows it, with the person's own adjustment on top", async () => {
    moon.decisions = [{ year: 1448, startISO: "2027-02-10", startConfirmed: true, days: null }];
    const on = async (date: string, hijriAdjust = 0) =>
      (await fetchPrayerTimes(23.81, 90.41, date, "Asia/Dhaka", "Dhaka", { country: "BD", hijriAdjust })).hijriDate;
    expect(await on("09-02-2027")).toMatchObject({ day: "30", month: "Shaʿbān" });
    expect(await on("10-02-2027")).toMatchObject({ day: "01", month: "Ramaḍān", year: "1448" });
    expect(await on("10-02-2027", 1)).toMatchObject({ day: "02", month: "Ramaḍān" });
  });
});
