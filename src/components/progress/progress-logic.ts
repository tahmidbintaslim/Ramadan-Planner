// What "My Ramadan" counts, as pure functions. The rules are the trackers' own: the five daily prayers, any Quran entry,
// the khatam's finished juz and the ticked amal, so a number here is the number on /plan.
import { quranStreak } from "@/components/plan/plan-logic";
import type { DayRecord } from "@/lib/day-records";
import { shiftISO } from "@/lib/local-day";
import { dateOfRoza, type RamadanMonth } from "@/lib/ramadan-month";
import { ODD_NIGHTS } from "@/lib/ramadan-nights";

export const DAILY_PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;

/** The five things a day can hold, in the order their marks are drawn. */
export const DAY_KINDS = ["prayers", "fast", "quran", "amal", "journal"] as const;
export type DayKind = (typeof DAY_KINDS)[number];

export interface DaySummary {
  day: number;
  dateISO: string;
  state: "past" | "today" | "upcoming";
  paused: boolean;
  /** Of the five daily prayers. */
  prayers: number;
  fast: boolean;
  quran: boolean;
  amal: number;
  journal: boolean;
}

/** Whether a Quran tracker entry holds anything (the streak on /plan uses the same rule). */
export const quranNoted = (q: Partial<DayRecord["quran"]>): boolean =>
  [q.para, q.surah, q.ayah, q.pages].some((v) => typeof v === "string" && v.trim() !== "");

export const has = (s: DaySummary, kind: DayKind): boolean => Boolean(s[kind]);

export interface DeviceMarks {
  fasts: ReadonlySet<string>;
  paused: ReadonlySet<string>;
  /** Dates a juz of the khatam was finished on. */
  juzDates: ReadonlySet<string>;
}

export function summarize(
  month: RamadanMonth,
  records: readonly DayRecord[],
  marks: DeviceMarks,
  todayISO: string,
  /** Today's amal count from the plan's live list. */
  amalToday: number | null = null,
): DaySummary[] {
  return records.map((r, i) => {
    const dateISO = dateOfRoza(month, i + 1);
    const state = dateISO < todayISO ? "past" : dateISO === todayISO ? "today" : "upcoming";
    return {
      day: i + 1,
      dateISO,
      state,
      paused: marks.paused.has(dateISO),
      prayers: DAILY_PRAYERS.filter((p) => r.prayers[p] === true).length,
      fast: marks.fasts.has(dateISO),
      quran: quranNoted(r.quran) || marks.juzDates.has(dateISO),
      amal: state === "today" && amalToday !== null ? amalToday : r.amal.length,
      journal: Boolean(r.journal.reflection.trim() || r.journal.myDua.trim()),
    };
  });
}

export interface Totals {
  fasts: number;
  prayers: number;
  amal: number;
  quranDays: number;
  journalDays: number;
}

export function totalsOf(days: readonly DaySummary[]): Totals {
  const count = (f: (d: DaySummary) => number | boolean) => days.reduce((n, d) => n + Number(f(d)), 0);
  return {
    fasts: count((d) => d.fast),
    prayers: count((d) => d.prayers),
    amal: count((d) => d.amal),
    quranDays: count((d) => d.quran),
    journalDays: count((d) => d.journal),
  };
}

export const hasAnything = (days: readonly DaySummary[]): boolean => days.some((d) => DAY_KINDS.some((k) => has(d, k)));

/** The Quran run on /plan's rule: consecutive days with Quran up to today, rest days left out. */
export const quranRun = (dates: ReadonlySet<string>, paused: ReadonlySet<string>, todayISO: string): number =>
  quranStreak(todayISO, (iso) => dates.has(iso), 30, (iso) => paused.has(iso));

export interface OddNight {
  night: number;
  /** The evening the night begins on (roza night - 1): night amal are kept under this date. */
  eveningDay: number;
  eveningISO: string;
  begun: boolean;
}

/** The odd nights of this Ramadan. A night counts as begun from its evening's date. */
export const oddNights = (month: RamadanMonth, todayISO: string): OddNight[] =>
  ODD_NIGHTS.filter((night) => night <= month.days).map((night) => {
    const eveningISO = shiftISO(month.startISO, night - 2);
    return { night, eveningDay: night - 1, eveningISO, begun: eveningISO <= todayISO };
  });
