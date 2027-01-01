// Which Ramadan "My Ramadan" is about, and which calendar date each of its days falls on. Pure: the status (the same
// /api/ramadan answer the rest of the app shows) and today's local date are parameters.
import { shiftISO } from "@/lib/local-day";
import { daysBetween, hijriOn, type MoonDecision } from "@/lib/moon";
import { hijriYearForDate, type RamadanStatus } from "@/lib/ramadan-date";

export { daysBetween };

export interface RamadanMonth {
  /** The year the daily logs are stored under (see hijriYearForDate). */
  year: number;
  /** Roza 1 (YYYY-MM-DD). */
  startISO: string;
  /** 29 or 30. */
  days: number;
}

export interface RamadanSeason {
  phase: "before" | "during" | "after";
  /** The Ramadan ahead, the current one, or the one that has just ended. */
  month: RamadanMonth;
  /** Today's roza, only during Ramadan. */
  day: number | null;
  /** Days until roza 1, only before Ramadan. */
  daysLeft: number | null;
}

export const dateOfRoza = (month: RamadanMonth, day: number): string => shiftISO(month.startISO, day - 1);

/** The roza a calendar date is, or null when it is outside the month. */
export function rozaOfDate(month: RamadanMonth, dateISO: string): number | null {
  const day = daysBetween(month.startISO, dateISO) + 1;
  return day >= 1 && day <= month.days ? day : null;
}

/** The day a date's log is kept under: its roza, or 1 for today outside Ramadan (as on the trackers). Null: no place for it. */
export const logDayOfDate = (months: RamadanMonth[], dateISO: string, todayISO: string): number | null =>
  months.map((m) => rozaOfDate(m, dateISO)).find((d) => d !== null) ?? (dateISO === todayISO ? 1 : null);

/** The middle of the month: no moon-sighting offset can move it into another Hijri year or month. */
export const midMonthISO = (month: RamadanMonth): string => shiftISO(month.startISO, 14);

const makeMonth = (startISO: string, days: number): RamadanMonth => ({
  startISO,
  days,
  year: hijriYearForDate(shiftISO(startISO, 14)),
});

/** The nearest Ramadan on the calendar the app's dates use: this one, else forwards or backwards. `sighted`: the country's sightings are entered. */
export function nearestRamadan(fromISO: string, adjustment: number, direction: 1 | -1, sighted = true): RamadanMonth {
  const inRamadan = (iso: string) => hijriOn(iso, adjustment, sighted ? [] : undefined).month === 9;
  let iso = fromISO;
  while (!inRamadan(iso)) iso = shiftISO(iso, direction);
  let start = iso;
  while (inRamadan(shiftISO(start, -1))) start = shiftISO(start, -1);
  let end = iso;
  while (inRamadan(shiftISO(end, 1))) end = shiftISO(end, 1);
  return makeMonth(start, daysBetween(start, end) + 1);
}

/** The day offset (the place's plus the person's own) that `status` was worked out with, or null when none fits. */
function adjustmentOf(status: Partial<RamadanStatus>, todayISO: string): number | null {
  const day = Number(status.hijriDay);
  return (
    [0, -1, 1, -2, 2, -3, 3, -4, 4].find((adj) => {
      const h = hijriOn(todayISO, adj, status.decisions && []);
      return h.day === day && h.month === status.hijriMonth;
    }) ?? null
  );
}

const validLength = (n: unknown): n is number => n === 29 || n === 30;

/**
 * The Ramadan to show today. During Ramadan the start follows the app's own day number, so roza 12 here is roza 12 on
 * every other screen, also with the Hijri adjustment. `fallbackAdjustment` (the place's offset) is used when the status
 * cannot tell its own.
 */
export function ramadanSeason(
  status: Partial<RamadanStatus>,
  todayISO: string,
  fallbackAdjustment: number,
): RamadanSeason {
  const known = adjustmentOf(status, todayISO);
  const adj = known ?? fallbackAdjustment;
  const day = status.currentDay;

  if (status.phase === "ramadan" && typeof day === "number" && day >= 1 && day <= 30) {
    const length = validLength(status.ramadanTotalDays)
      ? status.ramadanTotalDays
      : known !== null
        ? nearestRamadan(todayISO, known, 1, !!status.decisions).days
        : 30;
    return { phase: "during", month: makeMonth(shiftISO(todayISO, 1 - day), Math.max(length, day)), day, daysLeft: null };
  }

  const after = status.phase === "post-ramadan";
  const start = /^(\d{2})-(\d{2})-(\d{4})$/.exec(status.ramadanStartGregorian ?? "");
  const month =
    start && validLength(status.ramadanTotalDays)
      ? makeMonth(`${start[3]}-${start[2]}-${start[1]}`, status.ramadanTotalDays)
      : nearestRamadan(todayISO, adj, after ? -1 : 1, !!status.decisions);
  if (after) return { phase: "after", month, day: null, daysLeft: null };
  return { phase: "before", month, day: null, daysLeft: Math.max(0, daysBetween(todayISO, month.startISO)) };
}

/** The Ramadan before `month`: as the moon decided it (`decisions`, moved by the person's own adjustment), else by the calendar. */
export const previousRamadan = (month: RamadanMonth, decisions?: readonly MoonDecision[]): RamadanMonth => {
  const decided = decisions?.find((d) => d.year === month.year - 1);
  if (decided) return makeMonth(decided.startISO, decided.days ?? 30);
  // Same offset as `month`: the one that puts its first day on 1 Ramadan.
  const adj = adjustmentOf({ hijriDay: "1", hijriMonth: 9 }, month.startISO) ?? 0;
  return nearestRamadan(shiftISO(month.startISO, -40), adj, -1, !!decisions);
};

/** The recap opens for the last three days (roza 27 or 28 on) and stays after Ramadan. */
export const recapOpen = (season: RamadanSeason): boolean =>
  season.phase === "after" || (season.phase === "during" && season.day !== null && season.day >= season.month.days - 2);
