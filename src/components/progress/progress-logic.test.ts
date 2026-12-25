import { describe, expect, it } from "vitest";
import { quranStreak } from "@/components/plan/plan-logic";
import { EMPTY_DAY, type DayRecord } from "@/lib/day-records";
import type { RamadanMonth } from "@/lib/ramadan-month";
import { hasAnything, oddNights, quranRun, summarize, totalsOf, type DeviceMarks } from "./progress-logic";

const MONTH: RamadanMonth = { year: 1448, startISO: "2027-02-09", days: 30 };
const NONE: DeviceMarks = { fasts: new Set(), paused: new Set(), juzDates: new Set() };
const month = (filled: Record<number, Partial<DayRecord>>, days = 30): DayRecord[] =>
  Array.from({ length: days }, (_, i) => ({ ...EMPTY_DAY, ...filled[i + 1] }));

describe("summarize", () => {
  it("counts each day by the trackers' rules, with today's amal from the plan's live list", () => {
    const days = summarize(
      MONTH,
      month({
        1: { prayers: { fajr: true, isha: true, dhuhr: false, taraweeh: true }, amal: ["ক", "খ"], journal: { reflection: " ", myDua: "দোয়া" } },
        2: { quran: { ...EMPTY_DAY.quran, pages: "4" }, amal: ["ক"] },
      }),
      { ...NONE, fasts: new Set(["2027-02-09", "2026-02-20"]), juzDates: new Set(["2027-02-11"]) },
      "2027-02-10",
      3,
    );
    // Only the five daily prayers count; an older key (taraweeh) does not.
    expect(days[0]).toEqual({
      day: 1, dateISO: "2027-02-09", state: "past", paused: false, prayers: 2, fast: true, quran: false, amal: 2, journal: true,
    });
    expect(days[1]).toMatchObject({ state: "today", quran: true, amal: 3, journal: false });
    expect(days[2]).toMatchObject({ state: "upcoming", quran: true });
    // Last year's fast (2026) is not in this month's total.
    expect(totalsOf(days)).toEqual({ fasts: 1, prayers: 2, amal: 5, quranDays: 2, journalDays: 1 });
  });

  it("marks rest days, and a month of 29 days has 29", () => {
    const days = summarize({ ...MONTH, days: 29 }, month({}, 29), { ...NONE, paused: new Set(["2027-02-12"]) }, "2027-03-20");
    expect(days).toHaveLength(29);
    expect(days.filter((d) => d.paused).map((d) => d.day)).toEqual([4]);
    expect(days.at(-1)).toMatchObject({ dateISO: "2027-03-09", state: "past" });
    expect(hasAnything(days)).toBe(false);
  });
});

it("the Quran run is /plan's streak", () => {
  const dates = new Set(["2027-02-17", "2027-02-18", "2027-02-21"]);
  const paused = new Set(["2027-02-19", "2027-02-20"]);
  expect(quranRun(dates, new Set(), "2027-02-21")).toBe(quranStreak("2027-02-21", (d) => dates.has(d)));
  expect(quranRun(dates, paused, "2027-02-21")).toBe(3);
});

describe("oddNights", () => {
  it("ties each night to the evening before its roza", () => {
    const nights = oddNights(MONTH, "2027-03-05");
    expect(nights.map((n) => [n.night, n.eveningDay, n.eveningISO, n.begun])).toEqual([
      [21, 20, "2027-02-28", true],
      [23, 22, "2027-03-02", true],
      [25, 24, "2027-03-04", true],
      [27, 26, "2027-03-06", false],
      [29, 28, "2027-03-08", false],
    ]);
    expect(oddNights({ ...MONTH, days: 29 }, "2027-03-05")).toHaveLength(5);
  });
});
