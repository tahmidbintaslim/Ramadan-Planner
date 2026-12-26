// Loader server function for the district pages. PUBLIC read.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { districtById } from "@/lib/districts";
import { BD_TIME_ZONE } from "@/lib/user-location";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";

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
