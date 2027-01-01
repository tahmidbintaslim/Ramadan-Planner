// The moon decides when Ramadan starts and ends. Until the founder confirms a sighting (/admin/ramadan), the app counts
// with the Umm al-Qura calendar (the one the committees' dates stay closest to) and says that the dates are expected; a stored decision then moves every roza at once.
// Pure: the server reads the decisions (src/lib/moon-decisions.ts) and sends them along with the Ramadan status.
import { shiftISO } from "@/lib/local-day";

/** The country whose sightings the founder enters. The others keep their calculated calendar. */
export const MOON_COUNTRY = "BD";

export interface MoonDecision {
  /** Hijri year. */
  year: number;
  /** Roza 1 (YYYY-MM-DD). */
  startISO: string;
  /** False: a corrected expected date, still waiting for the moon. */
  startConfirmed: boolean;
  /** Null until the end is confirmed. */
  days: 29 | 30 | null;
}

/** The Ramadan near a date, and what is confirmed about it. */
export interface MoonMonth {
  startISO: string;
  days: number;
  startConfirmed: boolean;
  endConfirmed: boolean;
}

const DAY_MS = 86_400_000;

/** Whole days from `fromISO` to `toISO`. */
export const daysBetween = (fromISO: string, toISO: string): number =>
  Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / DAY_MS);

const UMALQURA = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  timeZone: "UTC",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

export interface HijriDay {
  day: number;
  month: number;
  year: number;
}

/** The Umm al-Qura date of a calendar date, moved by `shift` days. */
export function calendarHijri(dateISO: string, shift: number): HijriDay {
  const parts = UMALQURA.formatToParts(Date.parse(`${dateISO}T12:00:00Z`) + shift * DAY_MS);
  const value = (type: string) => Number.parseInt(parts.find((p) => p.type === type)?.value ?? "", 10);
  return { day: value("day"), month: value("month"), year: value("year") };
}

/** The decisions as a person sees them who moved their Hijri date by `adjust` days. */
export const shiftDecisions = (decisions: readonly MoonDecision[], adjust: number): MoonDecision[] =>
  decisions.map((d) => ({ ...d, startISO: shiftISO(d.startISO, -adjust) }));

/** Ramadan of a Hijri year on the calendar, moved by the place's offset: 29 or 30 days. */
function calendarRamadan(year: number, adjustment: number): { startISO: string; days: number } {
  // 1 Ramadan 1448 is 8 February 2027 on the calendar; a Hijri year has 354.367 days on average.
  let startISO = shiftISO("2027-02-08", Math.round((year - 1448) * 354.367) - 5 - adjustment);
  while (calendarHijri(startISO, adjustment).month !== 9) startISO = shiftISO(startISO, 1);
  startISO = shiftISO(startISO, 1 - calendarHijri(startISO, adjustment).day);
  return { startISO, days: calendarHijri(shiftISO(startISO, 29), adjustment).month === 9 ? 30 : 29 };
}

// Below, `decisions` left out means a country whose sightings nobody enters: the calendar counts as it is.

/** Ramadan of a Hijri year: as decided, else from the calendar's first day. Only a sighting ends it before its 30th day. */
export function ramadanOf(year: number, adjustment: number, decisions?: readonly MoonDecision[]): { startISO: string; days: number } {
  if (!decisions) return calendarRamadan(year, adjustment);
  const decided = decisions.find((d) => d.year === year);
  if (decided) return { startISO: decided.startISO, days: decided.days ?? 30 };
  return { startISO: calendarRamadan(year, adjustment).startISO, days: 30 };
}

/** The Ramadan being fasted, else the next one. */
export function currentRamadan(dateISO: string, adjustment: number, decisions?: readonly MoonDecision[]): { year: number; startISO: string; days: number } {
  let { year } = calendarHijri(dateISO, adjustment);
  if (daysBetween(ramadanOf(year, adjustment, decisions).startISO, dateISO) >= ramadanOf(year, adjustment, decisions).days) year += 1;
  return { year, ...ramadanOf(year, adjustment, decisions) };
}

/** The Hijri date: the calendar moved by `adjustment`, following that year's Ramadan (decided or not) from Sha'ban on. */
export function hijriOn(dateISO: string, adjustment: number, decisions?: readonly MoonDecision[]): HijriDay {
  const onCalendar = calendarHijri(dateISO, adjustment);
  if (!decisions) return onCalendar;
  const { year } = onCalendar;
  const { startISO, days } = ramadanOf(year, adjustment, decisions);
  const roza = daysBetween(startISO, dateISO) + 1;
  if (roza >= 1 && roza <= days) return { day: roza, month: 9, year };
  const calendar = calendarRamadan(year, adjustment);
  // The months after count from the day Eid fell on.
  if (roza > days) return calendarHijri(dateISO, adjustment + daysBetween(shiftISO(startISO, days), shiftISO(calendar.startISO, calendar.days)));
  // Sha'ban ends the day before roza 1: a later start gives it a 30th day, an earlier one takes it away.
  const calendarShaban = calendarHijri(shiftISO(calendar.startISO, -1), adjustment).day;
  const shaban = Math.min(30, Math.max(29, calendarShaban + daysBetween(calendar.startISO, startISO)));
  if (roza > -shaban) return { day: shaban + roza, month: 8, year };
  // shortcut: a start that needs a 31-day Sha'ban repeats Rajab's last day once; follow the earlier months' sightings if that ever shows.
  return onCalendar.month >= 8 ? calendarHijri(shiftISO(calendar.startISO, -calendarShaban - 1), adjustment) : onCalendar;
}

/** The Ramadan of `dateISO`'s year from a month before it until its Eid days, else undefined. */
export function moonMonth(dateISO: string, adjustment: number, decisions: readonly MoonDecision[]): MoonMonth | undefined {
  const { year } = calendarHijri(dateISO, adjustment);
  const month = ramadanOf(year, adjustment, decisions);
  const roza = daysBetween(month.startISO, dateISO) + 1;
  if (roza < -30 || roza > month.days + 3) return undefined;
  const decided = decisions.find((d) => d.year === year);
  return { ...month, startConfirmed: decided?.startConfirmed ?? false, endConfirmed: decided?.days != null };
}

/** What is confirmed about the month that starts on `startISO`: just after Eid the screens already show next year's. */
export const moonOfMonth = (moon: MoonMonth | undefined, startISO: string | undefined) => (moon?.startISO === startISO ? moon : undefined);

export interface MoonToday {
  /** The date's roza counted from the start: 0 or less before it, more than the month's days after it. */
  day: number;
  /** What still depends on a sighting today. */
  wait: "start" | "end" | null;
  /** Today's Hijri date itself is only expected. */
  expected: boolean;
}

/** What may be said as fact on `dateISO`. A start is waited for up to the latest day it can fall on (expected + 1). */
export function moonToday(moon: MoonMonth, dateISO: string): MoonToday {
  const day = daysBetween(moon.startISO, dateISO) + 1;
  if (!moon.startConfirmed && day >= -1 && day <= 2) return { day, wait: "start", expected: day >= 1 };
  // After 30 days it is Eid without a sighting, if the start was right.
  if (!moon.endConfirmed && day >= 29 && day <= (moon.startConfirmed ? 30 : 31)) return { day, wait: "end", expected: day >= 30 };
  return { day, wait: null, expected: false };
}
