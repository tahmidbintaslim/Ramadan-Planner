/**
 * Ramadan Timetable Service
 *
 * Fetches full Ramadan month Sehri & Iftar schedule from AlAdhan API.
 * Uses the Gregorian calendar endpoint (/v1/calendar/{year}/{month})
 * and filters for Hijri month 9 (Ramadan) days — this is more reliable
 * than the /hijriCalendar endpoint which can return 400 errors.
 *
 * Ramadan spans 2 Gregorian months, so we fetch both and merge.
 */

const ALADHAN_BASE = "https://api.aladhan.com/v1";

import { cachedFetch } from "@/lib/ttl-cache";
import { fastTimesFromAlAdhan } from "@/lib/fast-times";
import { todayISOInZone } from "@/lib/prayer-phase";
import { aladhanParams, resolveCalc, type CalcOptions } from "@/lib/calc-method";
import { hijriOffsetWithAdjust, resolveCountryCode } from "./hijri-offsets";
import { localDay, localRamadanDays } from "./local-prayer-times";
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
const cache = new Map<string, { data: RamadanTimetable; expiresAt: number }>();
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

// ── Strip timezone suffixes like " (+07)" or " (ICT)" from time strings ──

const DAY_MS = 24 * 60 * 60 * 1000;

/** Hijri month (1-12) of `date` in `timezone`, by the Umm al-Qura calendar. */
function hijriMonth(date: Date, timezone: string): number {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
        timeZone: timezone,
        month: "numeric",
    }).formatToParts(date);
    return parseInt(parts.find((p) => p.type === "month")?.value ?? "0", 10);
}

/**
 * Determine which Gregorian months to scan for Ramadan.
 *
 * Targets the current Ramadan, or the next one when today is outside it:
 * outside Ramadan the months around today hold no Hijri month 9, so the
 * timetable used to fail for most of the year. Walks forward from today to
 * the first day of Hijri month 9 (Umm al-Qura, computed locally) and
 * returns that Gregorian month with the one before and after. Ramadan
 * spans at most two Gregorian months, and the extra month on each side
 * absorbs the day or two by which AlAdhan's calendar method and the
 * per-country Hijri offset can differ from Umm al-Qura.
 */
export function getGregorianMonthsToScan(
    timezone: string,
    now: Date = new Date(),
): Array<{ year: number; month: number }> {
    let anchor = now;
    for (let i = 0; i < 400 && hijriMonth(anchor, timezone) !== 9; i++) {
        anchor = new Date(anchor.getTime() + DAY_MS);
    }

    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
    });
    const parts = formatter.format(anchor).split("-"); // YYYY-MM
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);

    const months: Array<{ year: number; month: number }> = [];
    for (let i = -1; i <= 1; i++) {
        let m = month + i;
        let y = year;
        if (m > 12) { m -= 12; y += 1; }
        if (m < 1) { m += 12; y -= 1; }
        months.push({ year: y, month: m });
    }
    return months;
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
    offset: number,
    methodParams: string,
): Promise<AlAdhanCalendarDay[]> {
    const url = `${ALADHAN_BASE}/calendar/${year}/${month}?latitude=${latitude}&longitude=${longitude}&${methodParams}&timezonestring=${encodeURIComponent(timezone)}&calendarMethod=MATHEMATICAL&adjustment=${offset}`;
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
 * Fetch the full Ramadan timetable for a location.
 *
 * Uses the Gregorian calendar endpoint and filters for Hijri month 9.
 * Fetches multiple Gregorian months since Ramadan spans ~2 months.
 */
export async function fetchRamadanTimetable(
    latitude: number,
    longitude: number,
    _hijriYear: string,
    timezone: string,
    locationLabel: string,
    calc: CalcOptions = {},
): Promise<RamadanTimetable> {
    const country = resolveCountryCode({ country: calc.country, timezone, latitude, longitude });
    if (country === MOON_COUNTRY) return moonTimetable(latitude, longitude, timezone, locationLabel, { ...calc, country });
    const methodParams = aladhanParams({ ...calc, country });
    const offset = hijriOffsetWithAdjust(country, calc.hijriAdjust);
    const cacheKey = `timetable-${latitude.toFixed(2)},${longitude.toFixed(2)},${timezone},${methodParams},${offset}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        return { ...cached.data, location: locationLabel };
    }

    // Fetch multiple Gregorian months and filter for Ramadan (Hijri month 9)
    const monthsToScan = getGregorianMonthsToScan(timezone);

    const allDays: AlAdhanCalendarDay[] = [];
    let complete = true;
    for (const { year, month } of monthsToScan) {
        // A network error throws (an HTTP error returns []); either way the month is missing.
        const monthData = await fetchGregorianMonth(year, month, latitude, longitude, timezone, offset, methodParams).catch(() => []);
        if (!monthData.length) complete = false;
        allDays.push(...monthData);
    }

    // Filter for Ramadan days only (Hijri month 9)
    const ramadanDays = allDays.filter(
        (d) => d.date.hijri.month.number === 9
    );

    if (!complete || ramadanDays.length === 0) {
        // AlAdhan down or unreachable: calculate the month here instead (not cached, so the next request retries).
        console.warn("AlAdhan calendar failed, using local calculation");
        const local = localRamadanDays(latitude, longitude, timezone, { ...calc, country }, offset);
        if (!local.length) throw new Error("No Ramadan days found in the current period.");
        return {
            days: local.map((d) => ({ day: d.day, gregorianDate: d.gregorianDate, weekday: d.weekday, sehri: d.sehri, iftar: d.iftar, fajr: d.fajr, maghrib: d.maghrib })),
            location: locationLabel,
            timezone,
            hijriYear: local[0].hijriYear,
            method: methodParams,
            calc: { ...resolveCalc({ ...calc, country }), ...(country ? { country } : {}) },
            source: "local",
        };
    }

    // Sort by Hijri day to ensure correct order
    ramadanDays.sort((a, b) => parseInt(a.date.hijri.day, 10) - parseInt(b.date.hijri.day, 10));

    // Deduplicate (in case of overlapping month fetches)
    const seen = new Set<number>();
    const uniqueDays = ramadanDays.filter((d) => {
        const hijriDay = parseInt(d.date.hijri.day, 10);
        if (seen.has(hijriDay)) return false;
        seen.add(hijriDay);
        return true;
    });

    const hijriYear = uniqueDays[0]?.date.hijri.year || _hijriYear;

    const days: TimetableDay[] = uniqueDays.map((d) => ({
        day: parseInt(d.date.hijri.day, 10),
        gregorianDate: d.date.gregorian.date,
        weekday: d.date.gregorian.weekday.en.slice(0, 3),
        // The same function as the Home's Sehri and Iftar (src/lib/fast-times.ts).
        ...fastTimesFromAlAdhan(d.timings),
    }));

    const timetable: RamadanTimetable = {
        days,
        location: locationLabel,
        timezone,
        hijriYear,
        method: methodParams,
        calc: { ...resolveCalc({ ...calc, country }), ...(country ? { country } : {}) },
    };

    if (cache.size >= 500) cache.clear();
    cache.set(cacheKey, { data: timetable, expiresAt: Date.now() + CACHE_TTL_MS });
    return timetable;
}

/**
 * Bangladesh: the month as the founder's moon decisions put it, each row with the times of its calendar date, so a
 * start that moves renumbers the rows and never shifts a time.
 */
async function moonTimetable(
    latitude: number,
    longitude: number,
    timezone: string,
    location: string,
    calc: CalcOptions & { country: string },
): Promise<RamadanTimetable> {
    const offset = hijriOffsetWithAdjust(calc.country, calc.hijriAdjust);
    const decisions = shiftDecisions(await loadMoonDecisions(calc.country), calc.hijriAdjust ?? 0);
    const todayISO = todayISOInZone(new Date(), timezone);
    const { year, startISO, days } = currentRamadan(todayISO, offset, decisions);
    const moon = moonMonth(todayISO, offset, decisions);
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
        calc: { ...resolveCalc(calc), country: calc.country },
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
    calc: CalcOptions & { country: string },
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
        months.map(([month, year]) => fetchGregorianMonth(year, month, latitude, longitude, timezone, 0, aladhanParams(calc)).catch(() => [])),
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
