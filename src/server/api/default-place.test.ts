import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start/server-only", () => ({}));
import { fetchPrayerTimes } from "@/lib/prayer-times";
import { fetchRamadanTimetable } from "@/lib/ramadan-timetable";
import { handleRamadanTimetable } from "./ramadan-timetable";
import { handleTimings } from "./timings";

const get = async (handler: (r: Request) => Promise<Response>, path: string) => (await handler(new Request(`https://example.test${path}`))).json();
const timings = { Imsak: "04:00", Fajr: "04:10", Sunrise: "05:30", Dhuhr: "12:00", Asr: "15:30", Maghrib: "18:00", Isha: "19:15" };

describe("a time zone without a default city and no coordinates", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline"))));
  afterEach(() => vi.unstubAllGlobals());

  it.each(["Europe/Rome", "America/Toronto", "Asia/Qatar"])("%s gets Dhaka as a whole, never Dhaka's sun on its own clock", async (tz) => {
    const body = await get(handleTimings, `/api/timings?tz=${tz}`);
    expect(body).toMatchObject({ timezone: "Asia/Dhaka", location: "ঢাকা, বাংলাদেশ" });
    expect(body.prayerTimes.iftar).toMatch(/^1[78]:/);
  });
});

it("one coordinate without the other is refused: the missing one would be Dhaka's", async () => {
  for (const [handler, path] of [[handleTimings, "timings"], [handleRamadanTimetable, "ramadan-timetable"]] as const) {
    expect((await handler(new Request(`https://example.test/api/${path}?tz=Europe/Rome&lat=41.9`))).status).toBe(400);
  }
});

describe("one place asked for under two names", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("each caller gets their own label from the shared times, never someone else's text", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () =>
      Response.json({ code: 200, data: { timings, date: { hijri: { day: "1", year: "1448", month: { number: 7, en: "Rajab", ar: "رجب" } }, gregorian: { date: "10-12-2026" } } } }),
    ));
    const ask = (label: string) => fetchPrayerTimes(51.5, -0.12, "10-12-2026", "Europe/London", label);
    expect((await ask("12 Private Road")).location).toBe("12 Private Road");
    expect((await ask("London")).location).toBe("London");
  });

  it("the same for the month's timetable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string | URL) => {
      const [, year, month] = /calendar\/(\d+)\/(\d+)/.exec(String(url)) ?? [];
      const day = { timings, date: { gregorian: { date: `10-${String(month).padStart(2, "0")}-${year}`, weekday: { en: "Wednesday" } }, hijri: { day: "1", year: "1448", month: { number: 9, en: "Ramadan", ar: "" } } } };
      return Response.json({ code: 200, data: [day] });
    }));
    const ask = (label: string) => fetchRamadanTimetable(51.5, -0.12, "", "Europe/London", label);
    expect((await ask("12 Private Road")).location).toBe("12 Private Road");
    expect((await ask("London")).location).toBe("London");
  });

  it("a very long label is refused, as /api/timings does", async () => {
    const res = await handleRamadanTimetable(new Request(`https://example.test/api/ramadan-timetable?location=${"a".repeat(121)}`));
    expect(res.status).toBe(400);
  });
});
