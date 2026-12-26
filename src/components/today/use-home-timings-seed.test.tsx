// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { PlaceSeedProvider } from "@/components/providers/place-seed-provider";
import { resetDataCacheForTests } from "@/lib/data-cache";
import { districtById } from "@/lib/districts";
import type { PlaceSeed } from "@/lib/place-seed";
import { calcRequestParams, locationFromDistrict } from "@/lib/user-location";
import { homeRequestUrls, useHomeTimings } from "./use-home-timings";

const DAY = "2027-02-20";
const sylhet = locationFromDistrict(districtById("sylhet")!);
const urls = homeRequestUrls(sylhet.tz, DAY, sylhet, calcRequestParams(sylhet));
const times = (fajr: string) => ({ prayerTimes: { fajr }, timezone: "Asia/Dhaka", location: "x" });
const seed = {
  now: 0,
  settings: { place: sylhet, hijriAdjust: 0, clock: "12h" },
  answers: { [urls.today]: times("05:01"), [urls.tomorrow]: times("05:00"), [urls.ramadan]: { phase: "ramadan", currentDay: 12 } },
} as unknown as PlaceSeed;
const wrapper = ({ children }: { children: ReactNode }) => <PlaceSeedProvider seed={seed}>{children}</PlaceSeedProvider>;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  resetDataCacheForTests();
});

it("shows the server's times while hydrating and after, without asking for them again", async () => {
  localStorage.setItem("rp_location", JSON.stringify(sylhet));
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const seen: string[] = [];
  const { result, rerender } = renderHook(({ enabled }) => {
    const home = useHomeTimings(DAY, { enabled });
    seen.push(`${home.status} ${home.timings?.prayerTimes.fajr}`);
    return home;
  }, { wrapper, hydrate: true, initialProps: { enabled: false } });
  rerender({ enabled: true });
  await waitFor(() => expect(localStorage.getItem("rp_data_cache_v2")).toContain("05:01"));
  expect(new Set(seen)).toEqual(new Set(["ready 05:01"]));
  expect(result.current).toMatchObject({ location: { districtId: "sylhet" }, ramadan: { currentDay: 12 }, tomorrow: { prayerTimes: { fajr: "05:00" } } });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("hydrates with the visitor's minute corrections already applied, and stores the answer as it came", async () => {
  const place = { ...sylhet, adjust: { fajr: 2 } };
  localStorage.setItem("rp_location", JSON.stringify(place));
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const own = { ...seed, settings: { ...seed.settings, place } } as PlaceSeed;
  const seen = new Set<string | undefined>();
  const { rerender } = renderHook(({ enabled }) => seen.add(useHomeTimings(DAY, { enabled }).timings?.prayerTimes.fajr), {
    wrapper: ({ children }: { children: ReactNode }) => <PlaceSeedProvider seed={own}>{children}</PlaceSeedProvider>,
    hydrate: true,
    initialProps: { enabled: false },
  });
  rerender({ enabled: true });
  await waitFor(() => expect(localStorage.getItem("rp_data_cache_v2")).toContain("05:01"));
  expect([...seen]).toEqual(["05:03"]);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("never shows the cookie's place once the device has another one", async () => {
  localStorage.setItem("rp_location", JSON.stringify(locationFromDistrict(districtById("khulna")!)));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(times("05:09"))));
  const { result } = renderHook(() => useHomeTimings(DAY), { wrapper, hydrate: true });
  expect(result.current.timings).toBeNull();
  await waitFor(() => expect(result.current.timings?.prayerTimes.fajr).toBe("05:09"));
});
