/**
 * Ramadan Timetable Service: the whole month's sehri and iftar. The month comes from our own Hijri calendar, the times
 * of its dates from the official table (Bangladesh), AlAdhan's Gregorian calendar, or our own calculation.
 */

const ALADHAN_BASE = "https://api.aladhan.com/v1";

import { cachedFetch } from "@/lib/ttl-cache";
import { fastTimesFromAlAdhan } from "@/lib/fast-times";
import { todayISOInZone } from "@/lib/prayer-phase";
import { aladhanParams, resolveCalc, type CalcOptions } from "@/lib/calc-method";
import { hijriOffsetWithAdjust, resolveCountryCode } from "./hijri-offsets";
import { localDay } from "./local-prayer-times";
import { shiftISO } from "./local-day";
import { loadMoonDecisions } from "./moon-decisions";
import { MOON_COUNTRY, currentRamadan, moonMonth, shiftDecisions, type MoonMonth } from "./moon";
import { officialTimes } from "./official-times";
import { fetchPrayerTimes } from "./prayer-times";

// ── Types ─────────────────────────────────────────────
export interface TimetableDay {
    /** Ramadan day (1-30) */
    day: number;
    /** Gregorian date DD-MM-YYYY */
    gregorianDate: string;
    /** Gregorian day name (Mon, Tue, etc.) */
    weekday: string;
    /** Sehri end time (Imsak) HH:MM */
    sehri: string;
    /** Iftar time (Maghrib) HH:MM */
    iftar: string;
    /** Fajr time HH:MM */
    fajr: string;
    /** Maghrib time HH:MM */
    maghrib: string;
    /** Not in the official table the other rows come from (the start moved): calculated. */
    calculated?: boolean;
}

export interface RamadanTimetable {
    days: TimetableDay[];
    location: string;
    timezone: string;
    hijriYear: string;
    method: string;
    /** The AlAdhan method id, Asr school and country the times were calculated for. */
    calc?: { method: number; school: number; country?: string };
    /** "ifb": the official Islamic Foundation table. "local": our server calculated it, AlAdhan was unreachable. */
    source?: "local" | "ifb";
    /** The user's own minute corrections are in these times (src/lib/time-adjust.ts). Never sent by the server. */
    adjusted?: boolean;
    /** Around Ramadan in Bangladesh: what is confirmed about its start and end. */
    moon?: MoonMonth;
}

// ── Cache ─────────────────────────────────────────────
const datedCache = new Map<string, { rows: FastTimes[]; expiresAt: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// ── AlAdhan calendar response types ───────────────────
interface AlAdhanCalendarTimings {
    Fajr: string;
    Sunrise: string;
    Dhuhr: string;
    Asr: string;
    Maghrib: string;
    Isha: string;
    Imsak: string;
    [key: string]: string;
}

interface AlAdhanCalendarDay {
    timings: AlAdhanCalendarTimings;
    date: {
        readable: string;
        timestamp: string;
        hijri: {
            date: string;
            day: string;
            month: { number: number; en: string; ar: string };
            year: string;
            weekday: { en: string; ar: string };
        };
        gregorian: {
            date: string; // DD-MM-YYYY
            day: string;
            month: { number: number; en: string };
            year: string;
            weekday: { en: string };
        };
    };
}

interface AlAdhanCalendarResponse {
    code: number;
    data: AlAdhanCalendarDay[];
}

/**
 * Fetch a single Gregorian month's calendar from AlAdhan
 */
async function fetchGregorianMonth(
    year: number,
    month: number,
    latitude: number,
    longitude: number,
    timezone: string,
    methodParams: string,
): Promise<AlAdhanCalendarDay[]> {
    const url = `${ALADHAN_BASE}/calendar/${year}/${month}?latitude=${latitude}&longitude=${longitude}&${methodParams}&timezonestring=${encodeURIComponent(timezone)}`;
    const res = await cachedFetch(url, 86400);

    if (!res.ok) {
        console.error(`AlAdhan calendar error for ${year}/${month}: ${res.status}`);
        return [];
    }

    const json: AlAdhanCalendarResponse = await res.json();
    if (json.code !== 200 || !json.data?.length) {
        return [];
    }

    return json.data;
}

// ── Core function ─────────────────────────────────────
/**
 * The current or next Ramadan for a place. The month is the one the Hijri date on every screen counts (src/lib/moon.ts:
 * Umm al-Qura with the place's offset; in Bangladesh the founder's moon decisions), and each row has the times of its
 * calendar date, so a start that moves renumbers the rows and never shifts a time.
 */
export async function fetchRamadanTimetable(
    latitude: number,
    longitude: number,
    timezone: string,
    location: string,
    options: CalcOptions = {},
): Promise<RamadanTimetable> {
    const country = resolveCountryCode({ country: options.country, timezone, latitude, longitude });
    const calc = { ...options, country };
    const offset = hijriOffsetWithAdjust(country, calc.hijriAdjust);
    const decisions = country === MOON_COUNTRY ? shiftDecisions(await loadMoonDecisions(country), calc.hijriAdjust ?? 0) : undefined;
    const todayISO = todayISOInZone(new Date(), timezone);
    const { year, startISO, days } = currentRamadan(todayISO, offset, decisions);
    const moon = decisions && moonMonth(todayISO, offset, decisions);
    const dates = Array.from({ length: days }, (_, i) => shiftISO(startISO, i).split("-").reverse().join("-"));
    const { rows, source } = await timesOfDates(latitude, longitude, timezone, location, calc, dates);
    return {
        days: rows.map((times, i) => ({
            day: i + 1,
            gregorianDate: dates[i],
            weekday: new Date(shiftISO(startISO, i)).toUTCString().slice(0, 3),
            ...times,
        })),
        location,
        timezone,
        hijriYear: String(year),
        method: aladhanParams(calc),
        calc: { ...resolveCalc(calc), ...(country ? { country } : {}) },
        ...(source ? { source } : {}),
        ...(moon ? { moon } : {}),
    };
}

type FastTimes = Pick<TimetableDay, "sehri" | "iftar" | "fajr" | "maghrib" | "calculated">;

/** Sehri, Fajr and iftar of each date (DD-MM-YYYY): the official table's, else AlAdhan's, else our own calculation. */
async function timesOfDates(
    latitude: number,
    longitude: number,
    timezone: string,
    location: string,
    calc: CalcOptions,
    dates: string[],
): Promise<{ rows: FastTimes[]; source?: RamadanTimetable["source"] }> {
    const official = dates.map((date) => officialTimes(latitude, longitude, date, calc));
    if (official.some(Boolean)) {
        // A date outside the table (the start moved) takes the times Today shows for it.
        const row = async (date: string): Promise<FastTimes> => {
            const { sehri, fajr, iftar, maghrib } = (await fetchPrayerTimes(latitude, longitude, date, timezone, location, calc)).prayerTimes;
            return { sehri, fajr, iftar, maghrib, calculated: true };
        };
        return { rows: await Promise.all(official.map((times, i) => times ?? row(dates[i]))), source: "ifb" };
    }

    const key = `dates-${latitude.toFixed(2)},${longitude.toFixed(2)},${timezone},${aladhanParams(calc)},${dates[0]},${dates.length}`;
    const cached = datedCache.get(key);
    if (cached && Date.now() < cached.expiresAt) return { rows: cached.rows };

    const months = [...new Set(dates.map((date) => date.slice(3)))].map((my) => my.split("-").map(Number));
    // A network error throws (an HTTP error returns []); either way the month is missing.
    const fetched = await Promise.all(
        months.map(([month, year]) => fetchGregorianMonth(year, month, latitude, longitude, timezone, aladhanParams(calc)).catch(() => [])),
    );
    const byDate = new Map(fetched.flat().map((d) => [d.date.gregorian.date, d.timings]));
    const rows = dates.flatMap((date) => (byDate.has(date) ? [fastTimesFromAlAdhan(byDate.get(date)!)] : []));
    if (rows.length === dates.length) {
        if (datedCache.size >= 500) datedCache.clear();
        datedCache.set(key, { rows, expiresAt: Date.now() + CACHE_TTL_MS });
        return { rows };
    }
    // AlAdhan down or unreachable: calculate the month here instead (not cached, so the next request retries).
    console.warn("AlAdhan calendar failed, using local calculation");
    return {
        rows: dates.map((date) => {
            const { sehri, fajr, iftar, maghrib } = localDay(latitude, longitude, date, timezone, calc);
            return { sehri, fajr, iftar, maghrib };
        }),
        source: "local",
    };
}
