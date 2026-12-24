// The official Bangladesh sehri, Fajr azan and iftar for a day, when the Islamic Foundation has published one.
// Every server path that turns a place and date into times (Today, timetable, reminders, calendar, MCP) uses this,
// so they all show the same official minute.
import { DISTRICTS } from "@/lib/districts";
import { resolveCalc, type CalcOptions } from "@/lib/calc-method";
import { IFB_1448, IFB_1448_FIRST_DAY } from "@/lib/ifb-1448";

const DAY_MS = 86_400_000;
const DHAKA_OFFSET_MS = 6 * 3_600_000;
const FIRST = Date.parse(IFB_1448_FIRST_DAY);
const place = (lat: number, lng: number) => `${lat.toFixed(2)},${lng.toFixed(2)}`;
const BY_PLACE = new Map(DISTRICTS.map((d) => [place(d.lat, d.lng), d.id]));

/** "515" -> "05:15"; `pm` adds 12 hours ("552" -> "17:52"). */
const hhmm = (v: string, pm = false) => {
  const n = Number(v);
  return `${String(Math.floor(n / 100) + (pm ? 12 : 0)).padStart(2, "0")}:${String(n % 100).padStart(2, "0")}`;
};

export interface OfficialTimes {
  sehri: string;
  fajr: string;
  iftar: string;
  maghrib: string;
}

/**
 * Official times for a chosen district (its own coordinates) on `date` (DD-MM-YYYY), else null: another place, another
 * date, or a method the user picked themselves. A raw device position is not matched: near a border the nearest
 * district town may be the wrong district, and its iftar could be a minute early.
 */
export function officialTimes(lat: number, lng: number, date: string, calc: CalcOptions): OfficialTimes | null {
  if (calc.country?.toUpperCase() !== "BD" || resolveCalc(calc).method !== 1) return null;
  const table = IFB_1448[BY_PLACE.get(place(lat, lng)) ?? ""];
  const day = (Date.parse(date.split("-").reverse().join("-")) - FIRST) / DAY_MS;
  if (!table || !(day >= 0 && day < 30)) return null;
  const [sehri, azan, iftar] = table.map((column) => column.split(" ")[day]);
  return { sehri: hhmm(sehri), fajr: hhmm(azan), iftar: hhmm(iftar, true), maghrib: hhmm(iftar, true) };
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The whole official Ramadan for a chosen district until it ends, else null (the caller then asks AlAdhan). */
export function officialRamadanDays(lat: number, lng: number, calc: CalcOptions, now = new Date()) {
  // A user who moved the Hijri date by a day gets shifted rows, which the published table does not have.
  if (calc.hijriAdjust || now.getTime() >= FIRST + 30 * DAY_MS - DHAKA_OFFSET_MS) return null;
  const days = [];
  for (let i = 0; i < 30; i++) {
    const at = new Date(FIRST + i * DAY_MS);
    const gregorianDate = at.toISOString().slice(0, 10).split("-").reverse().join("-");
    const times = officialTimes(lat, lng, gregorianDate, calc);
    if (!times) return null;
    days.push({ day: i + 1, gregorianDate, weekday: WEEKDAYS[at.getUTCDay()], ...times });
  }
  return days;
}
