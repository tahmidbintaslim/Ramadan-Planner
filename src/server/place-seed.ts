// Server render of the visitor's own place: reads the place cookie and answers, in process, the requests the page would
// otherwise send after hydration. The same handlers (validation, per-IP limit) answer both, so the data is identical.
import "@tanstack/react-start/server-only";
import { homeRequestUrls } from "@/components/today/use-home-timings";
import { DHAKA_LOCATION } from "@/components/today/use-live-times";
import { timetableUrl } from "@/lib/data-cache";
import { PLACE_COOKIE, parsePlaceCookie } from "@/lib/place-cookie";
import type { PlaceSeed } from "@/lib/place-seed";
import { todayISOInZone } from "@/lib/prayer-phase";
import { BD_TIME_ZONE, calcRequestParams } from "@/lib/user-location";
import { readCookie } from "./api/http";
import { rateLimitedRamadan, rateLimitedRamadanTimetable, rateLimitedTimings } from "./api/rate-limited";

/** A slow source must not hold up the page: past this it goes out without the answer and the browser asks, as before. */
export const SEED_LIMIT_MS = 1_000;

const HANDLERS: Record<string, (request: Request) => Promise<Response>> = {
  "/api/timings": rateLimitedTimings,
  "/api/ramadan": rateLimitedRamadan,
  "/api/ramadan-timetable": rateLimitedRamadanTimetable,
};

async function answer(url: string, headers: Headers) {
  try {
    const at = new URL(url, "http://localhost");
    const res = await HANDLERS[at.pathname](new Request(at, { headers }));
    return res.ok ? ((await res.json()) as PlaceSeed["answers"][string]) : null;
  } catch {
    return null;
  }
}

export async function placeSeed(request: Request, pathname: string, now = new Date()): Promise<PlaceSeed> {
  const settings = parsePlaceCookie(readCookie(request, PLACE_COOKIE));
  const place = settings?.place ?? null;
  const path = pathname.replace(/\/+$/, "");
  const urls: string[] = [];
  // The homepage shows Dhaka to a visitor with no place; /today then has nothing to show before onboarding.
  const day = path === "" ? (place ?? DHAKA_LOCATION) : path === "/today" ? place : null;
  if (day) urls.push(...Object.values(homeRequestUrls(day.tz, todayISOInZone(now, day.tz), day, calcRequestParams(day, settings?.hijriAdjust ?? 0))));
  if (path === "/timetable") urls.push(timetableUrl(place?.tz ?? BD_TIME_ZONE, place, settings?.hijriAdjust ?? 0).split("#")[0]);

  const answers: PlaceSeed["answers"] = {};
  const all = Promise.all(
    urls.map(async (url) => {
      const data = await answer(url, request.headers);
      if (data) answers[url] = data;
    }),
  );
  // Crawlers and first visits have no cookie: their /timetable waits for the default rows, as it always did.
  if (path === "/timetable" && !place) await all;
  else {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([all, new Promise((resolve) => (timer = setTimeout(resolve, SEED_LIMIT_MS)))]);
    clearTimeout(timer);
  }
  // A copy: an answer that arrives later must not change what this render saw.
  return { now: now.getTime(), settings, answers: { ...answers } };
}
