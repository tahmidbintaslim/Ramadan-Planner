// The guest's chosen location (first-run onboarding), kept on the device only (localStorage). The Home reads it
// to request /api/timings for that place without a geolocation prompt.
import { DEFAULT_DISTRICT_ID, districtById, nearestDistricts, type District } from "@/lib/districts";
import { defaultMethodForCountry, isCountryCode, isMethodId, isSchool, type MethodId, type School } from "@/lib/calc-method";
import { parseTimeAdjust, type TimeAdjust } from "@/lib/time-adjust";
import { getCountryCodeForCoordinates, getCountryCodeForTimezone } from "@/lib/hijri-offsets";

export const LOCATION_STORAGE_KEY = "rp_location";
/** Bangladesh's zone: district times are requested for it whatever the device zone is. */
export const BD_TIME_ZONE = "Asia/Dhaka";

/** district = picked from the list; geo = the device position (coarse); city = a place found by search; default = "later", Dhaka. */
export type LocationKind = "district" | "geo" | "city" | "default";

/** v2 adds the place name, country and calculation; a stored v1 value is migrated when read. */
export interface StoredLocation {
  v: 2;
  kind: LocationKind;
  /** The district picked, or the one nearest the device position (none outside Bangladesh). */
  districtId?: string;
  /** Coordinates rounded to 2 decimals. */
  lat: number;
  lng: number;
  /** IANA zone for the timings request. */
  tz: string;
  /** Place name (a searched city's, or the zone's city for a device position); districts are named from districtId. */
  label?: string;
  /** ISO 3166-1 alpha-2 country: picks the calculation method and the Hijri offset. */
  country?: string;
  /** AlAdhan method and Asr school (the country's default, or the user's choice in Settings). */
  method?: MethodId;
  school?: School;
  /** The user's minute corrections. They belong to the place: choosing another one starts from zero again. */
  adjust?: TimeAdjust;
  savedAt: string;
}

/** The country's default method and school, as stored with a new location. */
function withCountry(country: string | undefined): Pick<StoredLocation, "country" | "method" | "school"> {
  return country ? { country, ...defaultMethodForCountry(country) } : { ...defaultMethodForCountry(undefined) };
}

/** The country of a zone (offline, from the tz database's zones), else of the coarse coordinates. */
export function countryForPlace(tz: string, lat: number, lng: number): string | undefined {
  return getCountryCodeForTimezone(tz) ?? getCountryCodeForCoordinates(lat, lng);
}

/** "Asia/Dhaka" -> "Dhaka". */
export function zoneCity(tz: string): string {
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/** Round to 2 decimals (about 1 km): enough for prayer times, kinder to privacy and the CDN cache. */
export function coarse(value: number): number {
  return Math.round(value * 100) / 100;
}

export function locationFromDistrict(d: District, kind: "district" | "default" = "district", now = new Date()): StoredLocation {
  return {
    v: 2,
    kind,
    districtId: d.id,
    lat: coarse(d.lat),
    lng: coarse(d.lng),
    tz: BD_TIME_ZONE,
    ...withCountry("BD"),
    savedAt: now.toISOString(),
  };
}

/** A place found by the city search (Open-Meteo geocoding). */
export function locationFromCity(
  city: { name: string; country_code?: string; latitude: number; longitude: number; timezone?: string },
  now = new Date(),
): StoredLocation | null {
  if (!isValidTimeZone(city.timezone)) return null;
  const cc = city.country_code?.toUpperCase();
  const country = isCountryCode(cc) ? cc : countryForPlace(city.timezone, city.latitude, city.longitude);
  return {
    v: 2,
    kind: "city",
    lat: coarse(city.latitude),
    lng: coarse(city.longitude),
    tz: city.timezone,
    label: city.name.slice(0, 80),
    ...withCountry(country),
    savedAt: now.toISOString(),
  };
}

/** The "পরে করব" choice: Dhaka, marked as the default so the UI can say so. */
export function defaultLocation(now = new Date()): StoredLocation {
  return locationFromDistrict(districtById(DEFAULT_DISTRICT_ID)!, "default", now);
}

/** True for a zone the runtime knows (an IANA name such as "Asia/Dhaka"). */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** A device position abroad, in the device's own zone (Agartala or Siliguri, just over the border, keep Asia/Kolkata). */
export function locationFromCoords(lat: number, lng: number, deviceTz: string, now = new Date()): StoredLocation {
  const tz = isValidTimeZone(deviceTz) ? deviceTz : BD_TIME_ZONE;
  return {
    v: 2,
    kind: "geo",
    lat: coarse(lat),
    lng: coarse(lng),
    tz,
    // No free reverse geocoder without a key (Open-Meteo has none): the zone's city names the place.
    label: zoneCity(tz),
    ...withCountry(countryForPlace(tz, lat, lng)),
    savedAt: now.toISOString(),
  };
}

/** Next to Bangladesh a position cannot tell the country (Agartala is 25 km from a district town): the phone's zone does. */
const NEIGHBOUR_ZONES = ["Asia/Kolkata", "Asia/Calcutta", "Asia/Yangon", "Asia/Rangoon", "Asia/Kathmandu", "Asia/Katmandu", "Asia/Thimphu", "Asia/Thimbu"];

/**
 * The place for a device position. In Bangladesh, whatever other zone the phone's clock is set to, it is a district,
 * because only a district has the official times: the one with the nearest town, plus the next nearest for the visitor
 * to correct it (near a border the nearest town can be the neighbour's, whose iftar may be a minute early). Null when
 * a Bangladesh-zone device is not in Bangladesh.
 * shortcut: abroad the zone is the phone's, not the position's; look it up when phones on another zone matter there.
 */
export function detectPlace(lat: number, lng: number, deviceTz: string): { place: StoredLocation; near: District[] } | null {
  const near = NEIGHBOUR_ZONES.includes(deviceTz) ? [] : nearestDistricts(lat, lng);
  if (near.length) return { place: locationFromDistrict(near[0]), near };
  if (!isValidTimeZone(deviceTz) || deviceTz === BD_TIME_ZONE || deviceTz === "Asia/Dacca") return null;
  return { place: locationFromCoords(lat, lng, deviceTz), near };
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Parse a stored value (v2, or v1 migrated); anything malformed is treated as "no location" (onboarding shows again). */
export function parseStoredLocation(raw: string | null | undefined): StoredLocation | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Omit<Partial<StoredLocation>, "v"> & { v?: number };
    if (v?.v !== 1 && v?.v !== 2) return null;
    if (!["district", "geo", "default", ...(v.v === 2 ? ["city"] : [])].includes(v.kind as string)) return null;
    if (!finite(v.lat) || !finite(v.lng) || Math.abs(v.lat) > 90 || Math.abs(v.lng) > 180) return null;
    if (!isValidTimeZone(v.tz)) return null;
    if (v.districtId !== undefined && !districtById(v.districtId)) return null;
    if ((v.kind === "district" || v.kind === "default") && !v.districtId) return null;
    // A v1 value (or a v2 one without these) gets its country from the district, else the zone, and that
    // country's defaults; stored choices are kept when valid.
    const country = isCountryCode(v.country)
      ? v.country
      : v.districtId && v.kind !== "geo"
        ? "BD"
        : countryForPlace(v.tz, v.lat, v.lng);
    const d = withCountry(country);
    const adjust = parseTimeAdjust(v.adjust);
    const label = typeof v.label === "string" && v.label ? v.label.slice(0, 80) : v.kind === "geo" ? zoneCity(v.tz) : undefined;
    return {
      v: 2,
      kind: v.kind as LocationKind,
      ...(v.districtId ? { districtId: v.districtId } : {}),
      lat: coarse(v.lat),
      lng: coarse(v.lng),
      tz: v.tz,
      ...(label ? { label } : {}),
      ...(country ? { country } : {}),
      method: isMethodId(v.method) ? v.method : d.method,
      school: isSchool(v.school) ? v.school : d.school,
      ...(adjust ? { adjust } : {}),
      savedAt: typeof v.savedAt === "string" ? v.savedAt : "",
    };
  } catch {
    return null;
  }
}

export function readStoredLocation(): StoredLocation | null {
  try {
    return parseStoredLocation(localStorage.getItem(LOCATION_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Fired on window after the location is saved, so mounted screens (header, Today) follow at once. */
export const LOCATION_EVENT = "rp:location";

export function writeStoredLocation(loc: StoredLocation): boolean {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
    return true;
  } catch {
    return false;
  } finally {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(LOCATION_EVENT));
  }
}

/** Subscribe to location changes (this tab's saves and other tabs' storage writes). */
export function subscribeStoredLocation(onChange: () => void): () => void {
  // Only this module's keys (or a full clear, key null): any other tab's write (a tasbih count every second, the
  // data cache) used to restart the Today load, geolocation included.
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === LOCATION_STORAGE_KEY || e.key === HIJRI_ADJUST_KEY) onChange();
  };
  window.addEventListener(LOCATION_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(LOCATION_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Clerk keeps `__client_uat` (seconds of the last sign-in, "0" when signed out) on the app's domain. A non-zero
 * value means a session exists, which is known before clerk-js has loaded.
 */
export function signedInFromCookie(cookie: string): boolean {
  const m = /(?:^|;\s*)__client_uat=([^;]*)/.exec(cookie);
  const n = m ? Number.parseInt(decodeURIComponent(m[1]), 10) : 0;
  return Number.isFinite(n) && n > 0;
}

/** Request parameters for the stored location, for screens that would otherwise prompt for geolocation. */
export function storedRequestLocation(): { tz: string; lat: number; lng: number } | null {
  const loc = readStoredLocation();
  return loc ? { tz: loc.tz, lat: loc.lat, lng: loc.lng } : null;
}

// ── Hijri date adjustment (device setting, -2..2 days) ──

export const HIJRI_ADJUST_KEY = "rp_hijri_adjust";

export function readHijriAdjust(): number {
  try {
    const n = Number(localStorage.getItem(HIJRI_ADJUST_KEY));
    return Number.isInteger(n) && Math.abs(n) <= 2 ? n : 0;
  } catch {
    return 0;
  }
}

/** Saves the adjustment and fires LOCATION_EVENT, so screens refetch as they do for a new location. */
export function writeHijriAdjust(days: number): void {
  try {
    if (days === 0) localStorage.removeItem(HIJRI_ADJUST_KEY);
    else localStorage.setItem(HIJRI_ADJUST_KEY, String(Math.max(-2, Math.min(2, Math.trunc(days)))));
  } catch {
    // Storage unavailable: the adjustment stays 0.
  } finally {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(LOCATION_EVENT));
  }
}

/**
 * The calculation params every timings request sends (/api/timings, /api/ramadan, /api/ramadan-timetable): the
 * stored location's country, method and school, and the device's Hijri adjustment. Without a stored location
 * only the adjustment is sent; the server takes the country from the zone.
 */
export function calcRequestParams(loc: StoredLocation | null | undefined, hijriAdjust = readHijriAdjust()): Record<string, string> {
  const p: Record<string, string> = {};
  if (loc?.country) p.cc = loc.country;
  if (loc?.method !== undefined) p.method = String(loc.method);
  if (loc?.school !== undefined) p.school = String(loc.school);
  if (hijriAdjust) p.hadj = String(hijriAdjust);
  return p;
}

// Set once the visitor finishes or skips onboarding in this page session, so a failed write (full storage)
// cannot send them straight back to it.
let doneThisSession = false;

export function markOnboardingDone(): void {
  doneThisSession = true;
}

/**
 * True when this device has no chosen place, signed in or not: the zone's default city can be hours off. False on the
 * server, once onboarding was finished or skipped, and when storage cannot be read (it would loop back forever).
 */
export function needsOnboarding(): boolean {
  if (typeof window === "undefined" || doneThisSession) return false;
  try {
    localStorage.getItem(LOCATION_STORAGE_KEY);
  } catch {
    return false;
  }
  return readStoredLocation() === null;
}
