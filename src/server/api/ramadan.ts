// Server-only handler for GET /api/ramadan, ported from src/app/api/ramadan/route.ts.
import "@tanstack/react-start/server-only";
import { getRamadanStatus } from "@/lib/ramadan-date";
import { getCountryCodeForCoordinates, getCountryCodeForTimezone } from "@/lib/hijri-offsets";
import { guarded, isValidDateParam, isValidTimeZoneParam, json } from "./http";
import { calcFromSearchParams } from "./calc-params";

export const RAMADAN_CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=300";

export function handleRamadan(request: Request): Promise<Response> {
  return guarded("api/ramadan", () => run(request));
}

async function run(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const timezone = searchParams.get("tz") ?? "Asia/Dhaka";
  if (!isValidTimeZoneParam(timezone)) {
    return json({ error: "Invalid timezone" }, { status: 400 });
  }
  // `date` is the client's local YYYY-MM-DD. The answer is for that date, not the server's: it is cached under it, and
  // a phone's clock can be ahead at midnight.
  const date = searchParams.get("date");
  if (date !== null && !isValidDateParam(date)) {
    return json({ error: "Invalid date" }, { status: 400 });
  }
  // method/school are accepted (clients send one param set to every timings route) but do not change the date.
  const parsed = calcFromSearchParams(searchParams);
  if ("error" in parsed) return json({ error: parsed.error }, { status: 400 });
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const countryQuery = parsed.calc.country;
  const latitude = latParam ? Number.parseFloat(latParam) : null;
  const longitude = lngParam ? Number.parseFloat(lngParam) : null;
  const hasCoordinates =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);
  const countryFromCoords = hasCoordinates
    ? getCountryCodeForCoordinates(latitude, longitude)
    : undefined;
  const inferredCountry =
    countryQuery ?? countryFromCoords ?? getCountryCodeForTimezone(timezone);

  try {
    const status = await getRamadanStatus(
      timezone,
      inferredCountry,
      hasCoordinates ? { latitude, longitude } : undefined,
      parsed.calc.hijriAdjust ?? 0,
      date ?? undefined,
    );
    return json(status, { headers: { "Cache-Control": RAMADAN_CACHE_CONTROL } });
  } catch (error) {
    console.error("Ramadan status error:", error);
    return json({ error: "Failed to fetch Ramadan status" }, { status: 502 });
  }
}
