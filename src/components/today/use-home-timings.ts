import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { TimingData } from "@/types/database";
import type { RamadanStatus } from "@/lib/ramadan-date";
import { readKnownTimings, rememberTimings } from "@/lib/auto-night";
import { fetchCached, peekCached, peekSeed } from "@/lib/data-cache";
import { usePlaceSeed, type PlaceSeed } from "@/lib/place-seed";
import { timeAdjustHash, type TimeAdjust } from "@/lib/time-adjust";
import { calcRequestParams, readStoredLocation, subscribeStoredLocation, type StoredLocation } from "@/lib/user-location";

export type HomeTimingsStatus = "loading" | "ready" | "error";

export interface HomeTimings {
  status: HomeTimingsStatus;
  /** Today's timings from /api/timings, or the last known (cached) ones when offline (`cached`). */
  timings: TimingData | null;
  /** Tomorrow's timings (tomorrow's fajr and sehri end), or null when unavailable. */
  tomorrow: TimingData | null;
  /** True when `timings` came from the local cache, not a fresh answer: the hero labels it as sample. */
  cached: boolean;
  ramadan: RamadanStatus | null;
  /** The location chosen at onboarding (read after mount), or null: device zone, then the device position. */
  location: StoredLocation | null;
}

/** Coordinates rounded to 2 decimals (about 1 km): plenty for prayer times, kinder to privacy and the CDN cache. */
export function coarseCoord(value: number): string {
  return value.toFixed(2);
}

/**
 * The Home's requests for one local day. Every URL carries the date, so the CDN (cached per URL for an hour)
 * cannot answer a just-after-midnight request with yesterday's entry. /api/timings reads `date`; /api/ramadan
 * computes "today" itself and only validates `date`, which keys the cache.
 */
export function homeRequestUrls(
  tz: string,
  todayISO: string,
  coords?: { lat: number; lng: number },
  calc: Record<string, string> = {},
  adjust?: TimeAdjust,
): { today: string; tomorrow: string; ramadan: string } {
  const base = new URLSearchParams({ tz });
  if (coords) {
    base.set("lat", coarseCoord(coords.lat));
    base.set("lng", coarseCoord(coords.lng));
  }
  // Country, method, school and Hijri adjustment (calcRequestParams); the server defaults any that are absent.
  for (const [k, v] of Object.entries(calc)) base.set(k, v);
  const withParam = (key: string, value: string) => {
    const p = new URLSearchParams(base);
    p.set(key, value);
    return p.toString();
  };
  return {
    today: `/api/timings?${withParam("date", todayISO)}${timeAdjustHash(adjust)}`,
    tomorrow: `/api/timings?${withParam("date", nextDayISO(todayISO))}${timeAdjustHash(adjust)}`,
    ramadan: `/api/ramadan?${withParam("date", todayISO)}`,
  };
}

/** "2027-02-20" → "2027-02-21". */
export function nextDayISO(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Dhaka";
  } catch {
    return "Asia/Dhaka";
  }
}

/** "Asia/Dhaka" → "Dhaka", like the server's label fallback (not imported: keeps server code out of the bundle). */
function zoneCity(timeZone: string): string {
  return (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
}

function getPosition(): Promise<GeolocationPosition | null> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { timeout: 5000 }),
  );
}

/** Today's cached timings (Auto Night store) as a minimal TimingData, for offline use. */
function cachedTimings(tz: string, todayISO: string): TimingData | null {
  const known = readKnownTimings();
  if (!known || known.source !== "tz" || known.timezone !== tz || known.date !== todayISO) return null;
  const pt = known.prayerTimes;
  return {
    prayerTimes: {
      ...pt,
      sunrise: pt.sunrise ?? "",
      sehri: pt.sehri ?? pt.fajr,
      iftar: pt.maghrib,
    },
    hijriDate: { day: "", month: "", year: "", monthAr: "", monthBn: "" },
    gregorianDate: known.date,
    timezone: known.timezone,
    location: zoneCity(tz),
  };
}


const LOADING: HomeTimings = { status: "loading", timings: null, tomorrow: null, cached: false, ramadan: null, location: null };
const validTimings = (d: TimingData | null | undefined) => (d?.prayerTimes ? d : null);

/** The place the Home asks for: the stored location, else `fallback`, else the device zone (browser only). */
function homeRequest(todayISO: string, fallback: StoredLocation | undefined, coords?: { lat: number; lng: number }) {
  const own = readStoredLocation();
  const stored = own ?? fallback ?? null;
  const tz = stored?.tz ?? deviceTimeZone();
  const at = stored ? { lat: stored.lat, lng: stored.lng } : coords;
  return { own, stored, tz, urls: homeRequestUrls(tz, todayISO, at, calcRequestParams(stored), stored?.adjust) };
}

type Peek = <T>(url: string) => T | undefined;

/** The Home's data straight from the shared cache (a revisit or a reload), or null when today's times are not there. */
function homeFromCache({ stored, urls }: Pick<ReturnType<typeof homeRequest>, "stored" | "urls">, peek: Peek = peekCached): HomeTimings | null {
  const timings = validTimings(peek<TimingData>(urls.today));
  if (!timings) return null;
  return {
    status: "ready",
    timings,
    tomorrow: validTimings(peek<TimingData>(urls.tomorrow)),
    cached: false,
    ramadan: peek<RamadanStatus>(urls.ramadan) ?? null,
    location: stored,
  };
}

/** The same from the server's answers for the cookie's place (else `fallback`): the server and hydrating renders. */
function homeFromSeed(seed: PlaceSeed | null, todayISO: string, fallback: StoredLocation | undefined): HomeTimings | null {
  const stored = seed?.settings?.place ?? fallback;
  if (!seed || !stored) return null;
  const urls = homeRequestUrls(stored.tz, todayISO, stored, calcRequestParams(stored, seed.settings?.hijriAdjust ?? 0), stored.adjust);
  return homeFromCache({ stored, urls }, <T,>(url: string) => peekSeed<T>(seed, url));
}

/**
 * Home data: today's timings and the Ramadan status. With a location chosen at onboarding (district or coarse
 * device position) the requests use it and nothing prompts. Without one: first the device timezone (fast, no
 * prompt), then refined with the device location when the user allows it.
 * Refetches when `todayISO` changes (local midnight) and when the stored location changes (the location sheet).
 * `enabled: false` holds every request. `fallback` stands in when nothing is stored (the landing page: Dhaka, so it
 * never prompts for geolocation). Fresh timings are remembered for Auto Night mode. Answers come through the shared
 * data cache: a revisit renders them at once, and the shell's identical requests are not sent twice.
 */
export function useHomeTimings(
  todayISO: string,
  { enabled = true, fallback }: { enabled?: boolean; fallback?: StoredLocation } = {},
): HomeTimings & { retry: () => void } {
  // On a location/date transition never expose the previous request’s timings under the new selection.
  const presentKey = () => {
    if (!enabled) return null;
    const { stored, urls } = homeRequest(todayISO, fallback);
    return JSON.stringify([urls.today, stored?.kind, stored?.districtId]);
  };
  const key = useSyncExternalStore(subscribeStoredLocation, presentKey, () => null);
  const seed = usePlaceSeed();
  const [state, setState] = useState<(HomeTimings & { key: string }) | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState((prev) => (prev ? { ...prev, status: "loading" } : prev));
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    // Nothing is fetched (and nothing prompts) until the caller says so, e.g. while the first-run gate decides.
    if (!key) return;
    let aborted = false;
    // Effects run only in the browser, after hydration: reading localStorage here cannot cause a mismatch.
    if (presentKey() !== key) return;
    const request = homeRequest(todayISO, fallback);
    const { own, stored, tz } = request;
    const isCurrent = () => !aborted && presentKey() === key;

    const load = async (coords?: { lat: number; lng: number }) => {
      const { urls } = coords ? homeRequest(todayISO, fallback, coords) : request;
      const get = <T,>(url: string) => fetchCached<T>(url).catch(() => null);
      const [timings, tomorrow, ramadan] = await Promise.all([
        get<TimingData>(urls.today),
        get<TimingData>(urls.tomorrow),
        get<RamadanStatus>(urls.ramadan),
      ]);
      return { timings: validTimings(timings), tomorrow: validTimings(tomorrow), ramadan };
    };

    const run = async () => {
      const first = await load();
      if (!isCurrent()) return;
      if (first.timings) {
        // Fallback (landing) times are not this visitor's: Auto Night keeps its own.
        if (own || !fallback) rememberTimings(first.timings, stored ? "geo" : "tz");
        setState({
          key,
          status: "ready",
          timings: first.timings,
          tomorrow: first.tomorrow,
          cached: false,
          ramadan: first.ramadan,
          location: stored,
        });
      } else {
        const sameRequestCache = homeFromCache(request);
        // Auto Night stores no coordinates, so only a timezone-only result can safely use it.
        const offline = stored ? null : cachedTimings(tz, todayISO);
        setState((prev) => {
          if (prev?.key === key && prev.timings && !prev.cached) return { ...prev, status: "ready" };
          if (sameRequestCache) return { ...sameRequestCache, key, cached: true };
          const ramadan = first.ramadan ?? (prev?.key === key ? prev.ramadan : null);
          return offline
            ? { key, status: "ready", timings: offline, tomorrow: null, cached: true, ramadan, location: stored }
            : { key, status: "error", timings: null, tomorrow: null, cached: false, ramadan, location: stored };
        });
      }

      // A chosen location is final: no geolocation prompt on the Home.
      if (stored) return;
      const pos = await getPosition();
      if (!pos || !isCurrent()) return;
      const better = await load({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      if (!isCurrent() || !better.timings) return;
      rememberTimings(better.timings, "geo");
      setState({
        key,
        status: "ready",
        timings: better.timings,
        tomorrow: better.tomorrow,
        cached: false,
        ramadan: better.ramadan,
        location: null,
      });
    };

    void run();
    return () => {
      aborted = true;
    };
    // `fallback` is a module constant at its one call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  const current = key !== null && state?.key === key ? state : null;
  const cached = key !== null && current === null ? homeFromCache(homeRequest(todayISO, fallback)) : null;
  // No key yet (server, hydration, or the gate still deciding): what the server rendered stays on screen.
  const seeded = key === null ? homeFromSeed(seed, todayISO, fallback) : null;
  return { ...(current ?? cached ?? seeded ?? LOADING), retry };
}
