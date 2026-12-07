// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TimingData } from "@/types/database";
import type { StoredLocation } from "@/lib/user-location";
import { homeRequestUrls, useHomeTimings } from "./use-home-timings";

const mocks = vi.hoisted(() => ({
  stored: null as StoredLocation | null,
  listeners: new Set<() => void>(),
  fetchCached: vi.fn(),
  peekCached: vi.fn(),
  readKnownTimings: vi.fn(),
  rememberTimings: vi.fn(),
}));

vi.mock("@/lib/user-location", () => ({
  calcRequestParams: () => ({}),
  readStoredLocation: () => mocks.stored,
  subscribeStoredLocation: (listener: () => void) => {
    mocks.listeners.add(listener);
    return () => { mocks.listeners.delete(listener); };
  },
}));
vi.mock("@/lib/data-cache", () => ({
  fetchCached: mocks.fetchCached,
  peekCached: mocks.peekCached,
}));
vi.mock("@/lib/auto-night", () => ({
  readKnownTimings: mocks.readKnownTimings,
  rememberTimings: mocks.rememberTimings,
}));

const firstDate = "2027-02-09";
const secondDate = "2027-02-10";
const zone = "Asia/Dhaka";
const dhaka: StoredLocation = { v: 2, kind: "district", districtId: "dhaka", lat: 23.81, lng: 90.41, tz: zone, savedAt: "" };
const sylhet: StoredLocation = { ...dhaka, districtId: "sylhet", lat: 24.9, lng: 91.87 };
const dhakaTimes = { location: "Dhaka", timezone: zone, prayerTimes: { sehri: "05:15" } } as unknown as TimingData;
const sylhetTimes = { ...dhakaTimes, location: "Sylhet", prayerTimes: { ...dhakaTimes.prayerTimes, sehri: "05:08" } };

function key(place: StoredLocation, date = firstDate) {
  return homeRequestUrls(zone, date, place).today;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function select(place: StoredLocation) {
  act(() => {
    mocks.stored = place;
    mocks.listeners.forEach((notify) => notify());
  });
}

afterEach(cleanup);

beforeEach(() => {
  mocks.stored = dhaka;
  mocks.fetchCached.mockReset();
  mocks.peekCached.mockReset();
  mocks.readKnownTimings.mockReset();
});

describe("useHomeTimings scopes visible data to the requested district and date", () => {
  it("clears Dhaka data while the same-zone Sylhet request is pending", async () => {
    const pending = deferred<TimingData>();
    mocks.fetchCached.mockImplementation(async (url: string) => {
      if (url === key(dhaka)) return dhakaTimes;
      if (url === key(sylhet)) return pending.promise;
      return null;
    });
    const { result } = renderHook(() => useHomeTimings(firstDate));
    await waitFor(() => expect(result.current.timings).toEqual(dhakaTimes));

    select(sylhet);
    expect(result.current).toMatchObject({ status: "loading", timings: null, tomorrow: null, ramadan: null });
    await act(async () => { pending.resolve(sylhetTimes); });
    expect(result.current.timings).toEqual(sylhetTimes);
  });

  it("does not restore Dhaka data after a Sylhet request fails", async () => {
    mocks.fetchCached.mockImplementation(async (url: string) => {
      if (url === key(dhaka)) return dhakaTimes;
      throw new Error("offline");
    });
    const { result } = renderHook(() => useHomeTimings(firstDate));
    await waitFor(() => expect(result.current.timings).toEqual(dhakaTimes));

    select(sylhet);
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", timings: null, tomorrow: null, cached: false }));
  });

  it("never displays the previous date’s data at local midnight", async () => {
    const pending = deferred<TimingData>();
    const next = { ...dhakaTimes, prayerTimes: { ...dhakaTimes.prayerTimes, sehri: "05:14" } };
    mocks.fetchCached.mockImplementation(async (url: string) => {
      if (url === key(dhaka)) return dhakaTimes;
      if (url === key(dhaka, secondDate)) return pending.promise;
      return null;
    });
    const { result, rerender } = renderHook((date: string) => useHomeTimings(date), { initialProps: firstDate });
    // The first request also loads tomorrow. Supply that prefetch, then delay the next day's own request.
    pending.resolve(next);
    await waitFor(() => expect(result.current.timings).toEqual(dhakaTimes));
    const nextPending = deferred<TimingData>();
    mocks.fetchCached.mockImplementation(async (url: string) => url === key(dhaka, secondDate) ? nextPending.promise : null);

    rerender(secondDate);
    expect(result.current).toMatchObject({ status: "loading", timings: null });
    await act(async () => { nextPending.resolve(next); });
    expect(result.current.timings).toEqual(next);
  });
});
