import { describe, expect, it } from "vitest";
import { applyTimeAdjust, parseTimeAdjust, timeAdjustHash, withTimeAdjust } from "./time-adjust";

const TIMES = { sehri: "04:57", fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", iftar: "17:58", isha: "19:12" };

it("moves each time on its own; maghrib and iftar are one", () => {
  expect(applyTimeAdjust(TIMES, { sehri: -2, dhuhr: 30, maghrib: 3 })).toEqual({
    ...TIMES, sehri: "04:55", dhuhr: "12:44", maghrib: "18:01", iftar: "18:01",
  });
});

it("keeps a time on its own day", () => {
  expect(applyTimeAdjust({ fajr: "00:10", isha: "23:50" }, { fajr: -30, isha: 30 })).toEqual({ fajr: "00:00", isha: "23:59" });
});

describe("parseTimeAdjust", () => {
  it("keeps whole minutes from -30 to 30 and drops zeros and anything else", () => {
    expect(parseTimeAdjust({ sehri: 0, fajr: 30, dhuhr: 31, asr: 1.5, maghrib: "3", isha: -30, x: 4 })).toEqual({ fajr: 30, isha: -30 });
    for (const v of [undefined, null, "x", {}, { fajr: 0 }]) expect(parseTimeAdjust(v)).toBeUndefined();
  });
});

describe("withTimeAdjust", () => {
  const adjust = { fajr: 2, maghrib: -1 };
  it("adjusts a day's answer and marks it", () => {
    const day = { prayerTimes: TIMES, source: "aladhan" };
    expect(withTimeAdjust(day, timeAdjustHash(adjust))).toEqual({
      prayerTimes: { ...TIMES, fajr: "05:04", maghrib: "17:57", iftar: "17:57" }, source: "aladhan", adjusted: true,
    });
    expect(day.prayerTimes).toBe(TIMES);
  });
  it("adjusts every timetable row, and gives the same object for the same input (React snapshots)", () => {
    const table = { days: [{ day: 1, sehri: "05:15", fajr: "05:18", iftar: "17:52", maghrib: "17:52" }] };
    const out = withTimeAdjust(table, "#fajr=2&maghrib=-1");
    expect(out).toEqual({ days: [{ day: 1, sehri: "05:15", fajr: "05:20", iftar: "17:51", maghrib: "17:51" }], adjusted: true });
    withTimeAdjust(table, "#fajr=3");
    expect(withTimeAdjust(table, "#fajr=2&maghrib=-1")).toBe(out);
  });
  it("leaves other answers, and no adjustment, alone", () => {
    const status = { phase: "ramadan" };
    expect(withTimeAdjust(status, "#fajr=2")).toBe(status);
    expect(timeAdjustHash(undefined)).toBe("");
  });
});
