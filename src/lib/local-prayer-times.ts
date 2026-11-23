// Prayer times calculated on our own server (the `adhan` library), used only when AlAdhan cannot be reached, so
// Today, the timetable and reminders still have times. Same method, school and Bangladesh tune as the AlAdhan
// request (calc-method.ts, fast-times.ts); results agree with AlAdhan to about a minute (local-prayer-times.test.ts).
import { CalculationMethod, CalculationParameters, Coordinates, HighLatitudeRule, Madhab, PrayerTimes, Rounding } from "adhan";
import { resolveCalc, type CalcOptions, type MethodId } from "@/lib/calc-method";
import type { TimingData } from "@/types/database";
import { HIJRI_MONTHS_BN } from "./hijri-months";

/** AlAdhan method id -> adhan parameters. Methods adhan has no preset for use their Fajr/Isha angles (api.aladhan.com/v1/methods). */
function paramsFor(method: MethodId): CalculationParameters {
  const named: Partial<Record<MethodId, () => CalculationParameters>> = {
    1: CalculationMethod.Karachi,
    2: CalculationMethod.NorthAmerica,
    3: CalculationMethod.MuslimWorldLeague,
    4: CalculationMethod.UmmAlQura,
    5: CalculationMethod.Egyptian,
    7: CalculationMethod.Tehran,
    9: CalculationMethod.Kuwait,
    10: CalculationMethod.Qatar,
    11: CalculationMethod.Singapore,
    13: CalculationMethod.Turkey,
    15: CalculationMethod.MoonsightingCommittee,
    16: CalculationMethod.Dubai,
  };
  if (named[method]) {
    const p = named[method]!();
    // Match AlAdhan's per-method minute offsets, not adhan's: none, except Diyanet (adhan's are right) and Dubai.
    if (method === 16) p.methodAdjustments = { fajr: 0, sunrise: 0, dhuhr: 3, asr: 0, maghrib: 3, isha: 0 };
    else if (method !== 13) p.methodAdjustments = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
    return p;
  }
  // [fajr angle, isha angle or minutes after maghrib]
  const angles: Partial<Record<MethodId, [number, number, "min"?]>> = {
    0: [16, 14],
    8: [19.5, 90, "min"],
    12: [12, 12],
    14: [16, 15],
    17: [20, 18],
    18: [18, 18],
    19: [18, 17],
    20: [20, 18],
    21: [19, 17],
    22: [18, 77, "min"],
    23: [18, 18],
  };
  const [fajr, isha, unit] = angles[method] ?? [18, 17];
  return unit === "min" ? new CalculationParameters("Other", fajr, 0, isha) : new CalculationParameters("Other", fajr, isha);
}

function hhmm(d: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
}

const DAY_MS = 86_400_000;

/** Hijri date by Umm al-Qura, shifted by the country's offset (AlAdhan's `adjustment`). */
function hijriFor(day: Date, timezone: string, offsetDays: number) {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
    timeZone: timezone,
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(new Date(day.getTime() + offsetDays * DAY_MS));
  const get = (t: string) => parseInt(parts.find((p) => p.type === t)?.value ?? "0", 10);
  const month = get("month");
  return { day: String(get("day")).padStart(2, "0"), month, year: String(get("year")) };
}

const HIJRI_MONTHS_EN = [
  "", "Muḥarram", "Ṣafar", "Rabīʿ al-awwal", "Rabīʿ al-thānī", "Jumādá al-ūlá", "Jumādá al-ākhirah",
  "Rajab", "Shaʿbān", "Ramaḍān", "Shawwāl", "Dhū al-Qaʿdah", "Dhū al-Ḥijjah",
];
const HIJRI_MONTHS_AR = [
  "", "مُحَرَّم", "صَفَر", "رَبيع الأوَّل", "رَبيع الثاني", "جُمادى الأولى", "جُمادى الآخرة",
  "رَجَب", "شَعْبان", "رَمَضان", "شَوّال", "ذوالقعدة", "ذوالحجة",
];

export interface LocalDay {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  sehri: string;
  iftar: string;
}

/**
 * One day's times. `date` is DD-MM-YYYY (the place's calendar day). Sehri = Fajr - 10 min and Iftar = Maghrib, as
 * AlAdhan's Imsak and Maghrib; Bangladesh adds the IFB tune (Sehri = Fajr - 3, Iftar = sunset + 2).
 */
export function localDay(
  latitude: number,
  longitude: number,
  date: string,
  timezone: string,
  calc: CalcOptions,
  hijriOffsetDays = 0,
): LocalDay {
  const [d, m, y] = date.split("-").map(Number);
  const { method, school } = resolveCalc(calc);
  const params = paramsFor(method);
  params.madhab = school === 1 ? Madhab.Hanafi : Madhab.Shafi;
  // Iftar is never rounded earlier than sunset; the rest round to the nearest minute like AlAdhan.
  params.rounding = Rounding.None;
  params.highLatitudeRule = HighLatitudeRule.TwilightAngle; // AlAdhan's default latitudeAdjustmentMethod (angle based)
  const bd = calc.country?.toUpperCase() === "BD";
  // Umm al-Qura: Isha is 120 min after Maghrib in Ramadan (90 otherwise), as AlAdhan does.
  if (method === 4 && hijriFor(new Date(Date.UTC(y, m - 1, d, 12)), timezone, hijriOffsetDays).month === 9) params.ishaInterval = 120;
  // adhan reads the date's local Y/M/D; noon UTC keeps that day whatever the server's own zone.
  const t = new PrayerTimes(new Coordinates(latitude, longitude), new Date(Date.UTC(y, m - 1, d, 12)), params);
  const near = (x: Date, addMin = 0) => hhmm(new Date(Math.round(x.getTime() / 60_000) * 60_000 + addMin * 60_000), timezone);
  const up = (x: Date, addMin = 0) => hhmm(new Date(Math.ceil(x.getTime() / 60_000) * 60_000 + addMin * 60_000), timezone);
  const maghrib = up(t.maghrib, bd ? 2 : 0);
  return {
    fajr: near(t.fajr),
    sunrise: near(t.sunrise),
    dhuhr: near(t.dhuhr),
    asr: near(t.asr),
    maghrib,
    isha: near(t.isha),
    sehri: near(t.fajr, bd ? -3 : -10),
    iftar: maghrib,
  };
}

/** A full TimingData from local calculation (source "local"), the shape /api/timings returns. */
export function localTimingData(
  latitude: number,
  longitude: number,
  date: string,
  timezone: string,
  locationLabel: string,
  calc: CalcOptions,
  hijriOffsetDays: number,
): TimingData {
  const day = localDay(latitude, longitude, date, timezone, calc, hijriOffsetDays);
  const [d, m, y] = date.split("-").map(Number);
  const hijri = hijriFor(new Date(Date.UTC(y, m - 1, d, 12)), timezone, hijriOffsetDays);
  return {
    prayerTimes: day,
    hijriDate: {
      day: hijri.day,
      month: HIJRI_MONTHS_EN[hijri.month] ?? "",
      year: hijri.year,
      monthAr: HIJRI_MONTHS_AR[hijri.month] ?? "",
      monthBn: HIJRI_MONTHS_BN[hijri.month] ?? HIJRI_MONTHS_EN[hijri.month] ?? "",
    },
    gregorianDate: date,
    timezone,
    location: locationLabel,
    source: "local",
    calc: { ...resolveCalc(calc), ...(calc.country ? { country: calc.country } : {}) },
  };
}

/** The current or next Ramadan's days (Hijri month 9 after the offset), like fetchRamadanTimetable. */
export function localRamadanDays(
  latitude: number,
  longitude: number,
  timezone: string,
  calc: CalcOptions,
  hijriOffsetDays: number,
  now: Date = new Date(),
): { day: number; gregorianDate: string; weekday: string; sehri: string; iftar: string; fajr: string; maghrib: string; hijriYear: string }[] {
  const ymd = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "2-digit", month: "2-digit", year: "numeric" });
  // During Ramadan, start from its first day; otherwise walk forward to the next one.
  const today = hijriFor(now, timezone, hijriOffsetDays);
  const start = today.month === 9 ? now.getTime() - (parseInt(today.day, 10) - 1) * DAY_MS : now.getTime();
  const out = [];
  let started = false;
  for (let i = 0; i < 400 && out.length < 30; i++) {
    const at = new Date(start + i * DAY_MS);
    const h = hijriFor(at, timezone, hijriOffsetDays);
    if (h.month !== 9) {
      if (started) break;
      continue;
    }
    started = true;
    const date = ymd.format(at).replace(/\//g, "-");
    const t = localDay(latitude, longitude, date, timezone, calc, hijriOffsetDays);
    out.push({
      day: parseInt(h.day, 10),
      gregorianDate: date,
      weekday: new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short" }).format(at),
      sehri: t.sehri,
      iftar: t.iftar,
      fajr: t.fajr,
      maghrib: t.maghrib,
      hijriYear: h.year,
    });
  }
  return out;
}
