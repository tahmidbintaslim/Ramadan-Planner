/**
 * Ramadan Date Intelligence Service
 *
 * Worked out here, without a request: the Umm al-Qura calendar, moved by the place's offset and by the founder's
 * moon decision:
 * - Whether today is Ramadan, pre-Ramadan, or post-Ramadan
 * - The current Ramadan day (1-30) if during Ramadan
 * - Days until Ramadan starts (if pre-Ramadan)
 * - Ramadan start/end Gregorian dates for the current Hijri year
 */

import {
    getCountryCodeForTimezone,
    getHijriOffsetForCoordinates,
    getHijriOffsetForLocation,
    getHijriOffsetForTimezone,
} from "./hijri-offsets";
import { shiftISO } from "./local-day";
import { loadMoonDecisions } from "./moon-decisions";
import {
    MOON_COUNTRY,
    daysBetween,
    hijriOn,
    moonMonth,
    ramadanOf,
    shiftDecisions,
    type MoonDecision,
    type MoonMonth,
} from "./moon";

const HIJRI_MONTHS_EN: Record<number, string> = {
    1: "Muharram",
    2: "Safar",
    3: "Rabi' al-Awwal",
    4: "Rabi' al-Thani",
    5: "Jumada al-Awwal",
    6: "Jumada al-Thani",
    7: "Rajab",
    8: "Sha'ban",
    9: "Ramadan",
    10: "Shawwal",
    11: "Dhu al-Qi'dah",
    12: "Dhu al-Hijjah",
};

// ── Types ─────────────────────────────────────────────
export type RamadanPhase = "pre-ramadan" | "ramadan" | "post-ramadan";

export interface RamadanStatus {
    phase: RamadanPhase;
    /** Current Ramadan day (1-30), null if not Ramadan */
    currentDay: number | null;
    /** Days until Ramadan starts, null if already started or passed */
    daysUntil: number | null;
    /** Ramadan start date (Gregorian) DD-MM-YYYY */
    ramadanStartGregorian: string | null;
    /** Ramadan end date (Gregorian) DD-MM-YYYY */
    ramadanEndGregorian: string | null;
    /** Current Hijri date info */
    hijriMonth: number;
    hijriMonthName: string;
    hijriDay: string;
    hijriYear: string;
    /** Total days of Ramadan (29 or 30) */
    ramadanTotalDays: number | null;
    /** Around Ramadan in Bangladesh: what is confirmed about its start and end (moonToday says what that means today). */
    moon?: MoonMonth;
    /** Bangladesh: the founder's decisions as stored (maybe none yet), so a device without a network can go on counting with them. */
    decisions?: MoonDecision[];
}

// ── Core function ─────────────────────────────────────
/** The Ramadan status for a place and date, with the founder's moon decisions. */
export async function getRamadanStatus(
    timezone: string = "Asia/Dhaka",
    countryCode?: string,
    coordinates?: { latitude: number; longitude: number },
    /** The user's own Hijri date adjustment (days), added to the place's offset. */
    hijriAdjust = 0,
    /** The date asked about (YYYY-MM-DD); today in `timezone` unless given. */
    dateISO = todayKey(timezone),
): Promise<RamadanStatus> {
    const country = (countryCode ?? getCountryCodeForTimezone(timezone))?.toUpperCase();
    // A known country (the stored location's) gives its offset; otherwise the coordinates, then the zone.
    const placeAdj = countryCode
        ? getHijriOffsetForLocation(countryCode)
        : coordinates
            ? getHijriOffsetForCoordinates(coordinates.latitude, coordinates.longitude)
            : getHijriOffsetForTimezone(timezone);
    return ramadanStatusFor(country, dateISO, placeAdj, hijriAdjust, await loadMoonDecisions(country));
}

// ── Helpers ───────────────────────────────────────────
function todayKey(timezone: string): string {
    const now = new Date();
    return now.toLocaleDateString("en-CA", { timeZone: timezone }); // YYYY-MM-DD
}

/** The status with everything given: the same on the server and on a device without a network. */
export function ramadanStatusFor(
    country: string | undefined,
    dateISO: string,
    placeOffset: number,
    hijriAdjust: number,
    decisions: MoonDecision[],
): RamadanStatus {
    const adjustment = placeOffset + hijriAdjust;
    if (country?.toUpperCase() !== MOON_COUNTRY) return localRamadanStatus(dateISO, adjustment);
    const own = shiftDecisions(decisions, hijriAdjust);
    const moon = moonMonth(dateISO, adjustment, own);
    return {
        ...localRamadanStatus(dateISO, adjustment, own),
        ...(moon ? { moon } : {}),
        decisions,
    };
}

/** The status on the calendar moved by `adjustment`, with `decisions` (already moved by the person's own part of it). */
export function localRamadanStatus(todayISO: string, adjustment: number, decisions?: readonly MoonDecision[]): RamadanStatus {
    const { day, month, year } = hijriOn(todayISO, adjustment, decisions);
    const phase = month === 9 ? "ramadan" : month < 9 ? "pre-ramadan" : "post-ramadan";
    const { startISO, days } = ramadanOf(year, adjustment, decisions);
    const gregorian = (iso: string) => iso.split("-").reverse().join("-");
    // Afterwards the calendar tells the month again, unless a decision moved it.
    const known = phase !== "post-ramadan" || !!decisions?.some((d) => d.year === year);
    return {
        phase,
        currentDay: month === 9 ? day : null,
        daysUntil: phase === "pre-ramadan" ? daysBetween(todayISO, startISO) : null,
        ramadanStartGregorian: known ? gregorian(startISO) : null,
        ramadanEndGregorian: known ? gregorian(shiftISO(startISO, days - 1)) : null,
        hijriMonth: month,
        hijriMonthName: HIJRI_MONTHS_EN[month],
        hijriDay: String(day),
        hijriYear: String(year),
        ramadanTotalDays: known ? days : null,
    };
}

// ── Hijri year of a calendar date (no network) ────────
/** Used when the Umm al-Qura calendar is unavailable in this runtime. */
export const FALLBACK_RAMADAN_YEAR = 1448;

const UMALQURA = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", month: "numeric", day: "numeric" });
const umalqura = (at: Date, type: "month" | "day") => Number(UMALQURA.formatToParts(at).find((p) => p.type === type)?.value);

/**
 * Whether a "day 1" record of this date cannot be roza 1 of its Hijri year, because that is over: from mid-Ramadan to
 * Dhul Hijjah. Mid-month, so that no moon-sighting offset at either end of Ramadan matters.
 */
export function pastRozaOne(dateISO: string): boolean {
    const at = new Date(`${dateISO}T12:00:00Z`);
    const month = umalqura(at, "month");
    return month > 9 || (month === 9 && umalqura(at, "day") > 15);
}

/**
 * Whether a YYYY-MM-DD date is in Ramadan (Umm al-Qura month 9), widened by a day each side because local moon
 * sighting (e.g. Bangladesh) often starts and ends a day later.
 */
export function inRamadanWindow(dateISO: string): boolean {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
    if (!m) return false;
    return [-1, 0, 1].some((shift) => {
        const at = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + shift, 12));
        return umalqura(at, "month") === 9;
    });
}

/**
 * The Hijri year of a calendar date (YYYY-MM-DD, the user's local date), on the Umm al-Qura calendar. The planner
 * keys daily logs by this year so each Ramadan keeps its own day 1-30. Local moon-sighting offsets move dates by a
 * day or two, which never changes the year around Ramadan (the year turns at Muharram, months later).
 */
export function hijriYearForDate(dateISO: string): number {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
    if (!m) return FALLBACK_RAMADAN_YEAR;
    try {
        // Noon UTC of that calendar date, read in UTC, so no zone can move it to a neighbouring day.
        const at = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
        const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
            timeZone: "UTC",
            year: "numeric",
        }).formatToParts(at);
        const year = Number.parseInt(parts.find((p) => p.type === "year")?.value ?? "", 10);
        return Number.isInteger(year) && year >= 1400 && year <= 1600 ? year : FALLBACK_RAMADAN_YEAR;
    } catch {
        return FALLBACK_RAMADAN_YEAR;
    }
}
