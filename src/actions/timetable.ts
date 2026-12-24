// Loader server function for /timetable: the default (Dhaka) Ramadan timetable, so the page's HTML carries real
// sehri and iftar times for crawlers and first paint. PUBLIC read. It runs the same handler as
// GET /api/ramadan-timetable with the URL a visitor with no stored place requests, so the rows are identical.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DEFAULT_DISTRICT_ID, districtById } from "@/lib/districts";
import { BD_TIME_ZONE } from "@/lib/user-location";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";
import type { TimingData } from "@/types/database";

const getDefaultTimetableFn = createServerFn({ method: "GET" }).handler(async (): Promise<RamadanTimetable | null> => {
  const { handleRamadanTimetable } = await import("@/server/api/ramadan-timetable");
  try {
    const res = await handleRamadanTimetable(new Request("http://localhost/api/ramadan-timetable?tz=Asia%2FDhaka"));
    return res.ok ? ((await res.json()) as RamadanTimetable) : null;
  } catch {
    return null; // the screen then loads it on the client, as before
  }
});

/** The Dhaka timetable for the server render; `null` when the source fails. */
export async function getDefaultTimetable(): Promise<RamadanTimetable | null> {
  return getDefaultTimetableFn();
}

// One district's timetable for /sehri-iftar/$district (public, server render and client navigation alike).
const getDistrictTimetableFn = createServerFn({ method: "GET" })
  .validator((id: unknown) => z.string().max(40).parse(id))
  .handler(async ({ data: id }): Promise<RamadanTimetable | null> => {
    const district = districtById(id);
    if (!district) return null;
    const { fetchRamadanTimetable } = await import("@/lib/ramadan-timetable");
    return fetchRamadanTimetable(district.lat, district.lng, "", BD_TIME_ZONE, district.en, { country: "BD" });
  });

export async function getDistrictTimetable(id: string): Promise<RamadanTimetable | null> {
  return getDistrictTimetableFn({ data: id });
}

/** Today's and tomorrow's Dhaka times, so the homepage HTML shows real times instead of a loading box. */
const getDhakaDayFn = createServerFn({ method: "GET" }).handler(async (): Promise<DhakaDay | null> => {
  const { fetchPrayerTimes, todayDateString } = await import("@/lib/prayer-times");
  const dhaka = districtById(DEFAULT_DISTRICT_ID)!;
  const today = todayDateString(BD_TIME_ZONE);
  const next = new Date(Date.parse(today.split("-").reverse().join("-")) + 86_400_000).toISOString().slice(0, 10);
  const day = (date: string) => fetchPrayerTimes(dhaka.lat, dhaka.lng, date, BD_TIME_ZONE, dhaka.en, { country: "BD" });
  try {
    // A slow source must not hold up the homepage: past 1.5 s the page goes out without the times.
    const late = new Promise<null>((resolve) => setTimeout(resolve, 1_500, null));
    const days = await Promise.race([Promise.all([day(today), day(next.split("-").reverse().join("-"))]), late]);
    return days && { timings: days[0], tomorrow: days[1] };
  } catch {
    return null; // the page then loads them on the client, as before
  }
});

export interface DhakaDay {
  timings: TimingData;
  tomorrow: TimingData;
}

export async function getDhakaDay(): Promise<DhakaDay | null> {
  return getDhakaDayFn();
}
