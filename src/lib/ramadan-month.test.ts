import { describe, expect, it } from "vitest";
import { localRamadanStatus, type RamadanStatus } from "./ramadan-date";
import { dateOfRoza, nearestRamadan, previousRamadan, ramadanSeason, recapOpen, rozaOfDate } from "./ramadan-month";

// Bangladesh (-1): Ramadan 1448 is 9 February to 10 March 2027 (30 days).
const at = (iso: string, adj = -1) => ramadanSeason({ ...localRamadanStatus(iso, adj, []), decisions: [] }, iso, adj);

describe("ramadanSeason", () => {
  it("before Ramadan: the month ahead and the days left", () => {
    expect(at("2026-12-25")).toEqual({
      phase: "before",
      month: { year: 1448, startISO: "2027-02-09", days: 30 },
      day: null,
      daysLeft: 46,
    });
    expect(at("2027-02-08").daysLeft).toBe(1);
  });

  it("during Ramadan: every roza keeps its date from the first to the last day", () => {
    expect(at("2027-02-09")).toMatchObject({ phase: "during", day: 1, month: { startISO: "2027-02-09", days: 30, year: 1448 } });
    expect(at("2027-03-10")).toMatchObject({ phase: "during", day: 30, month: { startISO: "2027-02-09" } });
  });

  it("after Ramadan: the month that has just ended, until the Hijri year turns", () => {
    expect(at("2027-03-11")).toMatchObject({ phase: "after", month: { startISO: "2027-02-09", year: 1448, days: 30 } });
    expect(at("2027-05-30")).toMatchObject({ phase: "after", month: { startISO: "2027-02-09" } });
    expect(at("2027-07-01")).toMatchObject({ phase: "before", month: { year: 1449 } });
  });

  it("follows the person's own Hijri adjustment: the day number and the dates move together", () => {
    // Saudi Arabia (0) starts on the 8th; one more day back starts on the 10th.
    expect(at("2027-02-20", 0)).toMatchObject({ day: 13, month: { startISO: "2027-02-08" } });
    expect(at("2027-02-20", -2)).toMatchObject({ day: 11, month: { startISO: "2027-02-10" } });
    expect(at("2027-04-01", -2).month.startISO).toBe("2027-02-10");
  });

  it("uses the app's day number even when the source sends no dates or length", () => {
    const official = { phase: "ramadan", currentDay: 12, ramadanTotalDays: null, hijriDay: "12", hijriMonth: 9, decisions: [] } as Partial<RamadanStatus>;
    expect(ramadanSeason(official, "2027-02-20", -1)).toMatchObject({ day: 12, month: { startISO: "2027-02-09", days: 30 } });
    // A 30th day on a month said to have 29: the day is real.
    expect(ramadanSeason({ ...official, currentDay: 30, ramadanTotalDays: 29 }, "2027-03-10", -1).month.days).toBe(30);
  });

  it("knows 29 and 30 day months", () => {
    const lengths = new Set<number>();
    for (let y = 2026; y <= 2060; y += 1) lengths.add(nearestRamadan(`${y}-07-01`, -1, 1).days);
    expect([...lengths].every((n) => n === 29 || n === 30)).toBe(true);
    expect(ramadanSeason({ phase: "ramadan", currentDay: 5, ramadanTotalDays: 29 }, "2027-02-13", -1).month.days).toBe(29);
  });
});

it("maps dates to roza and back, and nothing outside the month", () => {
  const { month } = at("2027-02-20");
  expect(dateOfRoza(month, 21)).toBe("2027-03-01");
  expect(rozaOfDate(month, "2027-03-01")).toBe(21);
  expect(rozaOfDate(month, "2027-02-08")).toBeNull();
  expect(rozaOfDate(month, "2027-03-11")).toBeNull();
  // The same dates a year earlier belong to another Ramadan.
  expect(rozaOfDate(month, "2026-03-01")).toBeNull();
});

it("finds the Ramadan of the year before", () => {
  const month = previousRamadan(at("2026-12-25").month);
  expect(month.year).toBe(1447);
  expect(month.startISO).toBe("2026-02-19");
});

it("opens the recap for the last three days and afterwards", () => {
  expect(recapOpen(at("2027-03-07"))).toBe(false);
  expect(recapOpen(at("2027-03-08"))).toBe(true);
  expect(recapOpen(at("2027-03-11"))).toBe(true);
  expect(recapOpen(at("2026-12-25"))).toBe(false);
});
