import { cachedFetch } from "@/lib/ttl-cache";
import { cleanAlAdhanTime, fastTimesFromAlAdhan } from "@/lib/fast-times";
import { aladhanParams, resolveCalc, type CalcOptions } from "@/lib/calc-method";
import type { PrayerTimes, TimingData } from "@/types/database";
import { HIJRI_MONTHS_BN } from "./hijri-months";
import { hijriDateOf, localTimingData } from "./local-prayer-times";
import { loadMoonDecisions } from "./moon-decisions";
import { MOON_COUNTRY, hijriOn, moonMonth, shiftDecisions } from "./moon";
import { officialTimes } from "./official-times";
import { getHijriAdjustmentParams, hijriOffsetWithAdjust, resolveCountryCode } from "./hijri-offsets";

// AlAdhan API response types
interface AlAdhanTiming {
    Fajr: string;
    Sunrise: string;
    Dhuhr: string;
    Asr: string;
    Sunset: string;
    Maghrib: string;
    Isha: string;
    Imsak: string;
    Midnight: string;
    Firstthird: string;
    Lastthird: string;
}

interface AlAdhanHijriMonth {
    number: number;
    en: string;
    ar: string;
}

interface AlAdhanDate {
    hijri: {
        date: string;
        day: string;
        month: AlAdhanHijriMonth;
        year: string;
    };
    gregorian: {
        date: string;
    };
}

interface AlAdhanResponse {
    code: number;
    status: string;
    data: {
        timings: AlAdhanTiming;
        date: AlAdhanDate;
    };
}



// ── Cache ──────────────────────────────────────────────
// In-memory cache with 24-hour TTL keyed by "lat,lng,date"
const cache = new Map<string, { data: TimingData; expiresAt: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function cacheKey(lat: number, lng: number, date: string, timezone: string, upstream: string): string {
    // Round to 2 decimal places for sensible cache hits. The timezone is part of the key: the upstream answers
    // in that zone's wall-clock times, so the same coordinates asked with another tz must not share an entry.
    // So are the method, school, tune and Hijri adjustment (`upstream`).
    return `${lat.toFixed(2)},${lng.toFixed(2)},${date},${timezone},${upstream}`;
}

function getFromCache(key: string): TimingData | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        cache.delete(key);
        return null;
    }
    return entry.data;
}

function setCache(key: string, data: TimingData): void {
    // Evict old entries if cache grows too large (limit 500)
    if (cache.size > 500) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
    }
    cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

// ── Fetch from AlAdhan API ────────────────────────────
// Method and school come from the place's country (src/lib/calc-method.ts) unless the user picked others.
// IslamicAPI is no longer tried first: it cannot be asked for a method, so it would ignore the country's.
const ALADHAN_BASE = "https://api.aladhan.com/v1/timings";

/** One day's times: AlAdhan's (or our own calculation), with the official sehri, Fajr and iftar where published. */
export async function fetchPrayerTimes(
    latitude: number,
    longitude: number,
    date: string, // DD-MM-YYYY
    timezone: string,
    locationLabel: string,
    calc: CalcOptions = {},
): Promise<TimingData> {
    const country = resolveCountryCode({ country: calc.country, timezone, latitude, longitude });
    const data = await fetchCalculatedTimes(latitude, longitude, date, timezone, locationLabel, calc, country);
    const official = officialTimes(latitude, longitude, date, { ...calc, country });
    return {
        ...data,
        ...(official ? { prayerTimes: { ...data.prayerTimes, ...official }, official: true } : {}),
        ...(await moonOf(country, date.split("-").reverse().join("-"), calc.hijriAdjust)),
    };
}

/** Bangladesh: the Hijri date as the founder's moon decisions put it (the same as AlAdhan's without one). */
async function moonOf(country: string | undefined, dateISO: string, hijriAdjust = 0): Promise<Partial<TimingData>> {
    if (country !== MOON_COUNTRY) return {};
    const decisions = shiftDecisions(await loadMoonDecisions(country), hijriAdjust);
    const adjustment = hijriOffsetWithAdjust(country, hijriAdjust);
    const { day, month, year } = hijriOn(dateISO, adjustment, decisions);
    const moon = moonMonth(dateISO, adjustment, decisions);
    return { hijriDate: hijriDateOf({ day: String(day).padStart(2, "0"), month, year: String(year) }), ...(moon ? { moon } : {}) };
}

async function fetchCalculatedTimes(
    latitude: number,
    longitude: number,
    date: string,
    timezone: string,
    locationLabel: string,
    calc: CalcOptions,
    country: string | undefined,
): Promise<TimingData> {
    const methodParams = aladhanParams({ ...calc, country });
    const adjustmentParams = getHijriAdjustmentParams(hijriOffsetWithAdjust(country, calc.hijriAdjust));
    const key = cacheKey(latitude, longitude, date, timezone, methodParams + adjustmentParams);
    const cached = getFromCache(key);
    // The times are shared, the label is the caller's own: it can be an address someone typed.
    if (cached) return { ...cached, location: locationLabel };

    const url = `${ALADHAN_BASE}/${date}?latitude=${latitude}&longitude=${longitude}&${methodParams}&timezonestring=${encodeURIComponent(timezone)}${adjustmentParams}`;
    let json: AlAdhanResponse;
    try {
        const res = await cachedFetch(url, 86400); // cached 24h
        if (!res.ok) throw new Error(`AlAdhan API error: ${res.status} ${res.statusText}`);
        json = await res.json();
        if (json.code !== 200 || !json.data?.timings) throw new Error(`AlAdhan API returned code ${json.code}`);
    } catch (error) {
        // AlAdhan down or unreachable: calculate here instead (not cached, so the next request tries AlAdhan again).
        console.warn("AlAdhan timings failed, using local calculation:", error);
        const offset = hijriOffsetWithAdjust(country, calc.hijriAdjust);
        return localTimingData(latitude, longitude, date, timezone, locationLabel, { ...calc, country }, offset);
    }

    const timings = json.data.timings;
    const dateInfo = json.data.date;

    // Strip " (BST)" etc. timezone suffixes from time strings
    const clean = cleanAlAdhanTime;
    // Sehri and Iftar come from the same function as the timetable's rows (src/lib/fast-times.ts).
    const fast = fastTimesFromAlAdhan(timings);

    const prayerTimes: PrayerTimes = {
        fajr: fast.fajr,
        sunrise: clean(timings.Sunrise),
        dhuhr: clean(timings.Dhuhr),
        asr: clean(timings.Asr),
        maghrib: fast.maghrib,
        isha: clean(timings.Isha),
        sehri: fast.sehri, // Imsak = Sehri end time
        iftar: fast.iftar, // Iftar = Maghrib
    };

    const hijriMonth = dateInfo.hijri.month;

    const timingData: TimingData = {
        prayerTimes,
        hijriDate: {
            day: dateInfo.hijri.day,
            month: hijriMonth.en,
            year: dateInfo.hijri.year,
            monthAr: hijriMonth.ar,
            monthBn: HIJRI_MONTHS_BN[hijriMonth.number] ?? hijriMonth.en,
        },
        gregorianDate: dateInfo.gregorian.date,
        timezone,
        location: locationLabel,
        source: "aladhan",
        calc: { ...resolveCalc({ ...calc, country }), ...(country ? { country } : {}) },
    };

    setCache(key, timingData);
    return timingData;
}

// ── Defaults (Dhaka) ──────────────────────────────────
export const DHAKA_DEFAULTS = {
    latitude: 23.8103,
    longitude: 90.4125,
    timezone: "Asia/Dhaka",
    locationLabel: "ঢাকা, বাংলাদেশ",
} as const;

// ── Helper: derive location label from IANA timezone ──
// "Asia/Bangkok" → "Bangkok", "America/New_York" → "New York"
export function locationLabelFromTimezone(timezone: string): string {
    const parts = timezone.split("/");
    const city = parts[parts.length - 1];
    // Replace underscores with spaces: "New_York" → "New York"
    return city.replace(/_/g, " ");
}

// ── Helper: today's date as DD-MM-YYYY ────────────────
export function todayDateString(timezone: string): string {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
    // en-GB returns DD/MM/YYYY but AlAdhan API expects DD-MM-YYYY
    return formatter.format(now).replace(/\//g, "-");
}

// ── Helper: time until iftar ──────────────────────────
export function minutesUntilIftar(
    iftarTime: string,
    timezone: string
): number | null {
    const now = new Date();
    const [hh, mm] = iftarTime.split(":").map(Number);
    if (isNaN(hh) || isNaN(mm)) return null;

    // Build iftar Date in the user's timezone
    const todayStr = now.toLocaleDateString("en-CA", { timeZone: timezone }); // YYYY-MM-DD
    const iftarDate = new Date(`${todayStr}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`);

    // Approximate: if timezone offset difference matters, this is close enough for a countdown
    const diffMs = iftarDate.getTime() - now.getTime();
    if (diffMs < 0) return null; // Iftar has passed
    return Math.ceil(diffMs / 60000);
}
