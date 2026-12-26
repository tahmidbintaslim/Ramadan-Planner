/**
 * Ramadan Date Intelligence Service
 *
 * Uses AlAdhan Hijri Calendar API to determine:
 * - Whether today is Ramadan, pre-Ramadan, or post-Ramadan
 * - The current Ramadan day (1-30) if during Ramadan
 * - Days until Ramadan starts (if pre-Ramadan)
 * - Ramadan start/end Gregorian dates for the current Hijri year
 */

const ALADHAN_BASE = "https://api.aladhan.com/v1";

import { cachedFetch } from "@/lib/ttl-cache";
import {
    getConfiguredHijriOffset,
    getCountryCodeForTimezone,
    getHijriOffsetForCoordinates,
    getHijriOffsetForLocation,
    getHijriOffsetForTimezone,
} from "./hijri-offsets";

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

function normalizeHijriMonthName(name: string | undefined, monthNumber: number): string {
    const fallback = HIJRI_MONTHS_EN[monthNumber] ?? "Ramadan";
    if (!name || typeof name !== "string") return fallback;

    const cleaned = name
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[’ʻ`]/g, "'")
        .trim();

    return cleaned || fallback;
}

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
}

// ── Cache ─────────────────────────────────────────────
const cache = new Map<string, { data: RamadanStatus; expiresAt: number }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// ── AlAdhan API response types ────────────────────────
interface HijriCalendarDay {
    gregorian: {
        date: string; // DD-MM-YYYY
        day: string;
        month: { number: number; en: string };
        year: string;
    };
    hijri: {
        date: string;
        day: string;
        month: { number: number; en: string; ar: string };
        year: string;
    };
}

interface GToHResponse {
    code: number;
    data: {
        hijri: {
            date: string;
            day: string;
            month: { number: number; en: string; ar: string };
            year: string;
        };
        gregorian: {
            date: string;
            day: string;
            month: { number: number; en: string };
            year: string;
        };
    };
}

interface HijriCalendarResponse {
    code: number;
    data: HijriCalendarDay[];
}

// ── Core function ─────────────────────────────────────
/**
 * Get the current Ramadan status for a given timezone.
 * Uses AlAdhan API to convert today's date to Hijri, then determines phase.
 */
export async function getRamadanStatus(
    timezone: string = "Asia/Dhaka",
    countryCode?: string,
    coordinates?: { latitude: number; longitude: number },
    /** The user's own Hijri date adjustment (days), added to the place's offset. */
    hijriAdjust = 0,
): Promise<RamadanStatus> {
    const resolvedCountry = (countryCode ?? getCountryCodeForTimezone(timezone))?.toUpperCase();
    const configuredOffset = getConfiguredHijriOffset();
    // A known country (the stored location's) gives its offset; otherwise the coordinates, then the zone.
    const placeAdj = countryCode
        ? getHijriOffsetForLocation(countryCode)
        : coordinates
            ? getHijriOffsetForCoordinates(coordinates.latitude, coordinates.longitude)
            : getHijriOffsetForTimezone(timezone);
    const adj = placeAdj + hijriAdjust;
    const coordsKey = coordinates
        ? `${coordinates.latitude.toFixed(2)},${coordinates.longitude.toFixed(2)}`
        : "NA";
    const cacheKey = `ramadan-${timezone}-${resolvedCountry ?? "NA"}-coords:${coordsKey}-adj:${adj}-cfg:${configuredOffset ?? "none"}-${todayKey(timezone)}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
        return cached.data;
    }

    try {
        // Only use the global "official" endpoint for BD (or unknown country).
        // Non-BD locations should prefer location-aware AlAdhan+adjustment logic.
        const useOfficialForCountry =
            configuredOffset === null && hijriAdjust === 0 && (!resolvedCountry || resolvedCountry === "BD");
        if (useOfficialForCountry) {
            try {
                const base = (process.env.RAMADAN_OFFICIAL_API || "https://ramadan.munafio.com").replace(/\/$/, "");
                const dateParam = getTodayDate(timezone); // DD-MM-YYYY in target timezone
                const url = `${base}/api/check?date=${encodeURIComponent(dateParam)}`;
                const r = await cachedFetch(url, 1800);
                if (r.ok) {
                    const j = await r.json();
                    if (j?.status === "success" && j?.data) {
                        const d = j.data;
                        const isRamadan = !!d.isRamadan;
                        const hijri = d.hijriDate;
                        if (isRamadan && hijri) {
                            const dayNo = Number(hijri.day?.number ?? parseInt((hijri.date || "1-09-1447").split("-")[0], 10));
                            const totalDays = d.totalDays ?? null;
                            const status: RamadanStatus = {
                                phase: "ramadan",
                                currentDay: isNaN(dayNo) ? null : Math.min(Math.max(dayNo, 1), totalDays ?? 30),
                                daysUntil: null,
                                ramadanStartGregorian: null,
                                ramadanEndGregorian: null,
                                hijriMonth: hijri.month?.number ?? 9,
                                hijriMonthName: normalizeHijriMonthName(
                                    hijri.month?.title,
                                    hijri.month?.number ?? 9,
                                ),
                                hijriDay: String(hijri.day?.number ?? hijri.date?.split("-")[0] ?? "?"),
                                hijriYear: hijri.year ?? "",
                                ramadanTotalDays: totalDays,
                            };
                            cache.set(cacheKey, { data: status, expiresAt: Date.now() + CACHE_TTL_MS });
                            return status;
                        }
                        // Not Ramadan there: AlAdhan below also gives the dates and the countdown.
                    }
                }
            } catch (e) {
                console.warn("Munafio Ramadan API check failed, falling back to AlAdhan:", e);
            }
        }
        // Step 1: Get today's Hijri date
        const today = getTodayDate(timezone);
        const gToHUrl = `${ALADHAN_BASE}/gToH/${today}?calendarMethod=MATHEMATICAL&adjustment=${adj}`;
        const hijriRes = await cachedFetch(gToHUrl, 86400);

        if (!hijriRes.ok) {
            throw new Error(`AlAdhan gToH error: ${hijriRes.status}`);
        }

        const hijriJson: GToHResponse = await hijriRes.json();
        if (hijriJson.code !== 200) {
            throw new Error(`AlAdhan gToH returned code ${hijriJson.code}`);
        }

        const { hijri } = hijriJson.data;
        const hijriMonth = hijri.month.number;
        const hijriDay = parseInt(hijri.day, 10);
        const hijriYear = hijri.year;

        let status: RamadanStatus;

        if (hijriMonth === 9) {
            // We're IN Ramadan
            const ramadanDates = await getRamadanGregorianDates(
                hijriYear,
                adj,
            );
            status = {
                phase: "ramadan",
                currentDay: hijriDay,
                daysUntil: null,
                ramadanStartGregorian: ramadanDates.start,
                ramadanEndGregorian: ramadanDates.end,
                hijriMonth,
                hijriMonthName: normalizeHijriMonthName(hijri.month.en, hijriMonth),
                hijriDay: hijri.day,
                hijriYear,
                ramadanTotalDays: ramadanDates.totalDays,
            };
        } else if (
            hijriMonth < 9 ||
            (hijriMonth === 8 && hijriDay <= 30)
        ) {
            // Pre-Ramadan: calculate days until Ramadan 1
            const daysUntil = await calculateDaysUntilRamadan(
                hijriMonth,
                hijriDay,
                hijriYear,
                timezone,
                adj,
            );
            const ramadanDates = await getRamadanGregorianDates(
                hijriYear,
                adj,
            );
            status = {
                phase: "pre-ramadan",
                currentDay: null,
                daysUntil,
                ramadanStartGregorian: ramadanDates.start,
                ramadanEndGregorian: ramadanDates.end,
                hijriMonth,
                hijriMonthName: normalizeHijriMonthName(hijri.month.en, hijriMonth),
                hijriDay: hijri.day,
                hijriYear,
                ramadanTotalDays: ramadanDates.totalDays,
            };
        } else {
            // Post-Ramadan (month 10-12)
            status = {
                phase: "post-ramadan",
                currentDay: null,
                daysUntil: null,
                ramadanStartGregorian: null,
                ramadanEndGregorian: null,
                hijriMonth,
                hijriMonthName: normalizeHijriMonthName(hijri.month.en, hijriMonth),
                hijriDay: hijri.day,
                hijriYear,
                ramadanTotalDays: null,
            };
        }

        cache.set(cacheKey, { data: status, expiresAt: Date.now() + CACHE_TTL_MS });
        return status;
    } catch (error) {
        console.error("Ramadan status fetch error:", error);
        return localRamadanStatus(todayKey(timezone), adj);
    }
}

// ── Get Ramadan start/end Gregorian dates ─────────────
async function getRamadanGregorianDates(
    hijriYear: string,
    adjustment: number,
): Promise<{ start: string; end: string; totalDays: number }> {
    try {
        // AlAdhan shifts the Gregorian result here but the Hijri date in gToH
        // and /calendar, so the sign flips: -1 (BD) must start Ramadan a day
        // later, as the timetable does.
        const hToGUrl = `${ALADHAN_BASE}/hToGCalendar/9/${hijriYear}?calendarMethod=MATHEMATICAL&adjustment=${-adjustment}`;
        // Try hToGCalendar first
        const res = await cachedFetch(hToGUrl, 604800); // 7 days

        if (res.ok) {
            const json: HijriCalendarResponse = await res.json();
            if (json.code === 200 && json.data.length) {
                const days = json.data;
                return {
                    start: days[0].gregorian.date,
                    end: days[days.length - 1].gregorian.date,
                    totalDays: days.length,
                };
            }
        }

        // Fallback: scan Gregorian calendar for the current year
        // and find Ramadan days by checking Hijri month 9
        return await getRamadanDatesFromGregorian(adjustment);
    } catch {
        return await getRamadanDatesFromGregorian(adjustment);
    }
}

/**
 * Fallback: scan Gregorian months to find Ramadan start/end dates.
 * Uses the more reliable /v1/calendar endpoint.
 */
async function getRamadanDatesFromGregorian(adjustment: number): Promise<{
    start: string;
    end: string;
    totalDays: number;
}> {
    try {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth() + 1; // 1-indexed

        // Scan current month ± 1 to find Ramadan days
        const monthsToCheck = [month - 1, month, month + 1].filter(
            (m) => m >= 1 && m <= 12
        );

        const allRamadanDays: Array<{ gregDate: string }> = [];

        for (const m of monthsToCheck) {
            const res = await cachedFetch(
                `${ALADHAN_BASE}/calendar/${year}/${m}?latitude=23.8103&longitude=90.4125&method=1&calendarMethod=MATHEMATICAL&adjustment=${adjustment}`,
                604800,
            );
            if (!res.ok) continue;

            const json = await res.json();
            if (json.code !== 200 || !json.data) continue;

            for (const day of json.data) {
                if (day.date?.hijri?.month?.number === 9) {
                    allRamadanDays.push({
                        gregDate: day.date.gregorian.date,
                    });
                }
            }
        }

        if (allRamadanDays.length > 0) {
            return {
                start: allRamadanDays[0].gregDate,
                end: allRamadanDays[allRamadanDays.length - 1].gregDate,
                totalDays: allRamadanDays.length,
            };
        }
    } catch {
        // fall through
    }

    return {
        start: null as unknown as string,
        end: null as unknown as string,
        totalDays: 30,
    };
}

// ── Calculate days until Ramadan ──────────────────────
async function calculateDaysUntilRamadan(
    currentHijriMonth: number,
    currentHijriDay: number,
    hijriYear: string,
    timezone: string,
    adjustment: number,
): Promise<number> {
    try {
        // Get the Gregorian date of Ramadan 1
        const ramadanDates = await getRamadanGregorianDates(hijriYear, adjustment);
        if (!ramadanDates.start) return 0;

        // Parse DD-MM-YYYY
        const [dd, mm, yyyy] = ramadanDates.start.split("-").map(Number);
        const ramadanStart = new Date(yyyy, mm - 1, dd);

        const today = new Date();
        const todayStr = today.toLocaleDateString("en-CA", { timeZone: timezone });
        const [y, m, d] = todayStr.split("-").map(Number);
        const todayDate = new Date(y, m - 1, d);

        const diffMs = ramadanStart.getTime() - todayDate.getTime();
        const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

        return Math.max(0, diffDays);
    } catch {
        // Rough estimate based on Hijri months
        const monthsLeft = 9 - currentHijriMonth - 1;
        const daysInCurrentMonth = 30 - currentHijriDay;
        return monthsLeft * 29.5 + daysInCurrentMonth;
    }
}

// ── Helpers ───────────────────────────────────────────
function getTodayDate(timezone: string): string {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
    // en-GB → DD/MM/YYYY, AlAdhan expects DD-MM-YYYY
    return formatter.format(now).replace(/\//g, "-");
}

function todayKey(timezone: string): string {
    const now = new Date();
    return now.toLocaleDateString("en-CA", { timeZone: timezone }); // YYYY-MM-DD
}

const CIVIL_HIJRI = new Intl.DateTimeFormat("en-u-ca-islamic-civil-nu-latn", {
    timeZone: "UTC",
    day: "numeric",
    month: "numeric",
    year: "numeric",
});

/** The civil Hijri date of a calendar date, moved by `shift` days. */
export function civilHijri(dateISO: string, shift: number): { day: number; month: number; year: number } {
    const parts = CIVIL_HIJRI.formatToParts(Date.parse(`${dateISO}T12:00:00Z`) + shift * 86_400_000);
    const value = (type: string) => Number.parseInt(parts.find((p) => p.type === type)?.value ?? "", 10);
    return { day: value("day"), month: value("month"), year: value("year") };
}

/**
 * The status without the network, for when AlAdhan cannot answer. The civil Islamic calendar is the one AlAdhan's
 * MATHEMATICAL method uses (the two agreed on all 243 days compared, 2026 to 2030), so the answer does not change
 * when the source comes back.
 */
export function localRamadanStatus(todayISO: string, adjustment: number): RamadanStatus {
    const DAY = 86_400_000;
    const today = Date.parse(`${todayISO}T12:00:00Z`);
    const hijriOf = (offset: number) => civilHijri(todayISO, offset + adjustment);
    const gregorian = (offset: number) => new Date(today + offset * DAY).toISOString().slice(0, 10).split("-").reverse().join("-");

    const { day, month, year } = hijriOf(0);
    const phase = month === 9 ? "ramadan" : month < 9 ? "pre-ramadan" : "post-ramadan";
    const status: RamadanStatus = {
        phase,
        currentDay: month === 9 ? day : null,
        daysUntil: null,
        ramadanStartGregorian: null,
        ramadanEndGregorian: null,
        hijriMonth: month,
        hijriMonthName: normalizeHijriMonthName(undefined, month),
        hijriDay: String(day),
        hijriYear: String(year),
        ramadanTotalDays: null,
    };
    if (phase === "post-ramadan") return status;

    let start = month === 9 ? 1 - day : 0;
    while (hijriOf(start).month !== 9) start++;
    let end = start;
    while (hijriOf(end + 1).month === 9) end++;
    return {
        ...status,
        daysUntil: phase === "pre-ramadan" ? start : null,
        ramadanStartGregorian: gregorian(start),
        ramadanEndGregorian: gregorian(end),
        ramadanTotalDays: end - start + 1,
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
