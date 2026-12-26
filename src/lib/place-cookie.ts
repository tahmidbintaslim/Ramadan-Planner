// The chosen place in a small first-party functional cookie, so the server can put that place's times in the HTML
// (localStorage, the source of truth, is unreadable there). Never a device position: `kind: "geo"` gets no cookie.
import { parseClockFormat, readClockFormat, subscribeClockFormat, type ClockFormat } from "@/lib/clock-format";
import { districtById } from "@/lib/districts";
import {
  locationFromDistrict,
  parseStoredLocation,
  readHijriAdjust,
  readStoredLocation,
  subscribeStoredLocation,
  type StoredLocation,
} from "@/lib/user-location";

export const PLACE_COOKIE = "rp_place";
const MAX_CHARS = 600;
const YEAR_SECONDS = 31_536_000;

export interface PlaceSettings {
  place: StoredLocation;
  hijriAdjust: number;
  clock: ClockFormat;
}

/** The cookie's value, or null when there is no place or it came from the device position. */
export function placeCookieValue(place: StoredLocation | null, hijriAdjust: number, clock: ClockFormat): string | null {
  if (!place || place.kind === "geo") return null;
  return JSON.stringify({ ...place, savedAt: undefined, hijriAdjust, clock });
}

/** Strict: the cookie is untrusted input. Null for anything that is not a district or a listed city. */
export function parsePlaceCookie(raw: string | null | undefined): PlaceSettings | null {
  if (!raw || raw.length > MAX_CHARS) return null;
  const parsed = parseStoredLocation(raw);
  if (!parsed || parsed.kind === "geo") return null;
  const { hijriAdjust, clock } = JSON.parse(raw) as { hijriAdjust?: unknown; clock?: unknown };
  const district = parsed.kind === "city" ? undefined : districtById(parsed.districtId);
  return {
    // A district's coordinates and zone come from our own list.
    place: district
      ? { ...locationFromDistrict(district, parsed.kind as "district" | "default"), method: parsed.method, school: parsed.school, ...(parsed.adjust ? { adjust: parsed.adjust } : {}), savedAt: "" }
      : { ...parsed, savedAt: "" },
    hijriAdjust: typeof hijriAdjust === "number" && Number.isInteger(hijriAdjust) && Math.abs(hijriAdjust) <= 2 ? hijriAdjust : 0,
    clock: parseClockFormat(clock),
  };
}

function syncPlaceCookie(): void {
  const value = placeCookieValue(readStoredLocation(), readHijriAdjust(), readClockFormat());
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${PLACE_COOKIE}=${encodeURIComponent(value ?? "")}; path=/; max-age=${value ? YEAR_SECONDS : 0}; samesite=lax${secure}`;
}

/** Browser: writes the cookie from the stored place now (also for visitors from before it existed) and on every change. */
export function watchPlaceCookie(): () => void {
  syncPlaceCookie();
  const stops = [subscribeStoredLocation(syncPlaceCookie), subscribeClockFormat(syncPlaceCookie)];
  return () => stops.forEach((stop) => stop());
}
