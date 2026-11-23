import { describe, expect, it } from "vitest";
import { localDay, localRamadanDays, localTimingData } from "./local-prayer-times";

const min = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

// AlAdhan answers for the same requests (method/school/tune from calc-method.ts), fetched 21 Nov 2026.
const CASES = [
  {
    name: "Dhaka, Karachi + Hanafi + IFB tune",
    args: [23.81, 90.41, "20-02-2027", "Asia/Dhaka", { country: "BD" }] as const,
    aladhan: { sehri: "05:09", fajr: "05:12", sunrise: "06:28", dhuhr: "12:12", asr: "16:19", maghrib: "17:58", isha: "19:12" },
  },
  {
    name: "London midsummer, MWL (high-latitude rule)",
    args: [51.51, -0.13, "21-06-2027", "Europe/London", { country: "GB" }] as const,
    aladhan: { sehri: "02:21", fajr: "02:31", sunrise: "04:43", dhuhr: "13:02", asr: "17:25", maghrib: "21:22", isha: "23:27" },
  },
  {
    name: "Riyadh in Ramadan, Umm al-Qura (Isha + 120)",
    args: [24.71, 46.68, "25-02-2027", "Asia/Riyadh", { country: "SA" }] as const,
    aladhan: { sehri: "04:52", fajr: "05:02", sunrise: "06:20", dhuhr: "12:06", asr: "15:25", maghrib: "17:53", isha: "19:53" },
  },
  {
    name: "Dubai, method 16",
    args: [25.2, 55.27, "10-02-2027", "Asia/Dubai", { country: "AE" }] as const,
    aladhan: { sehri: "05:29", fajr: "05:39", sunrise: "06:57", dhuhr: "12:36", asr: "15:45", maghrib: "18:12", isha: "19:28" },
  },
  {
    name: "Istanbul, Diyanet",
    args: [41.01, 28.98, "10-02-2027", "Europe/Istanbul", { country: "TR" }] as const,
    aladhan: { sehri: "06:22", fajr: "06:32", sunrise: "07:58", dhuhr: "13:23", asr: "16:11", maghrib: "18:39", isha: "19:59" },
  },
];

describe("localDay (fallback when AlAdhan is unreachable)", () => {
  it.each(CASES)("$name matches AlAdhan within a minute; iftar never earlier", ({ args, aladhan }) => {
    const [lat, lng, date, tz, calc] = args;
    const local = localDay(lat, lng, date, tz, calc);
    for (const [k, v] of Object.entries(aladhan)) {
      expect(Math.abs(min(local[k as keyof typeof local]) - min(v)), k).toBeLessThanOrEqual(1);
    }
    expect(min(local.iftar)).toBeGreaterThanOrEqual(min(aladhan.maghrib));
    expect(local.iftar).toBe(local.maghrib);
  });

  it("gives the Hijri date and marks the source", () => {
    const data = localTimingData(23.81, 90.41, "20-02-2027", "Asia/Dhaka", "Dhaka", { country: "BD" }, 0);
    expect(data.source).toBe("local");
    expect(data.hijriDate).toMatchObject({ month: "Ramaḍān", year: "1448" });
    expect(data.calc).toEqual({ method: 1, school: 1, country: "BD" });
  });

  it("builds the whole next Ramadan, from day 1, outside Ramadan", () => {
    const days = localRamadanDays(23.81, 90.41, "Asia/Dhaka", { country: "BD" }, 0, new Date("2026-11-21T06:00:00Z"));
    expect(days[0]).toMatchObject({ day: 1, hijriYear: "1448" });
    expect(days.map((d) => d.day)).toEqual(Array.from({ length: days.length }, (_, i) => i + 1));
    expect(days.length).toBeGreaterThanOrEqual(29);
  });

  it("starts from day 1 when asked in the middle of Ramadan", () => {
    const days = localRamadanDays(23.81, 90.41, "Asia/Dhaka", { country: "BD" }, 0, new Date("2027-02-20T06:00:00Z"));
    expect(days[0].day).toBe(1);
  });
});
