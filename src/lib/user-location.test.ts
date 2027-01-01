// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { districtById } from "./districts";
import { officialTimes } from "./official-times";
import {
  LOCATION_STORAGE_KEY,
  calcRequestParams,
  coarse,
  locationFromCity,
  readHijriAdjust,
  writeHijriAdjust,
  defaultLocation,
  isValidTimeZone,
  storedRequestLocation,
  detectPlace,
  locationFromDistrict,
  parseStoredLocation,
  readStoredLocation,
  needsOnboarding,
  signedInFromCookie,
  writeStoredLocation,
} from "./user-location";

const NOW = new Date("2027-02-20T07:00:00Z");

afterEach(() => localStorage.clear());

describe("building a location", () => {
  it("a picked district uses its coordinates and Bangladesh's zone", () => {
    expect(locationFromDistrict(districtById("sylhet")!, "district", NOW)).toEqual({
      v: 2, kind: "district", districtId: "sylhet", lat: 24.9, lng: 91.87, tz: "Asia/Dhaka", country: "BD", method: 1, school: 1,
      savedAt: NOW.toISOString(),
    });
  });

  it("'later' is Dhaka, marked as the default", () => {
    expect(defaultLocation(NOW)).toMatchObject({ kind: "default", districtId: "dhaka", lat: 23.81, lng: 90.41 });
  });

  it("a device position in Bangladesh becomes its district, so it gets the official times; the position is not kept", () => {
    const dhaka = detectPlace(23.7461, 90.3742, "Asia/Dhaka")!;
    expect(dhaka.place).toMatchObject({ kind: "district", districtId: "dhaka", lat: 23.81, lng: 90.41, tz: "Asia/Dhaka", country: "BD" });
    expect(officialTimes(dhaka.place.lat, dhaka.place.lng, "20-02-2027", { country: "BD", method: 1, school: 1 })).not.toBeNull();
    // The neighbours are offered too: the nearest town can be another district's.
    expect(dhaka.near).toHaveLength(3);
    expect(detectPlace(23.81, 90.41, "Mars/Olympus")!.place.districtId).toBe("dhaka");
    // A phone in Chattogram whose clock is set to another country.
    expect(detectPlace(22.3569, 91.7832, "Asia/Bangkok")!.place).toMatchObject({ districtId: "chattogram", tz: "Asia/Dhaka", country: "BD" });
    // A phone still on Bangladesh's zone in London: neither place would be right.
    expect(detectPlace(51.5, -0.12, "Asia/Dhaka")).toBeNull();
    // Eastern Nepal and southern Bhutan are within 100 km of Panchagarh, but keep their own clock.
    expect(detectPlace(26.64, 87.99, "Asia/Kathmandu")!.place).toMatchObject({ kind: "geo", tz: "Asia/Kathmandu" });
    expect(detectPlace(26.9, 89.1, "Asia/Thimphu")!.place).toMatchObject({ kind: "geo", tz: "Asia/Thimphu" });
  });

  it("a device position abroad is rounded to 2 decimals and keeps the device's zone", () => {
    expect(coarse(23.810331)).toBe(23.81);
    expect(coarse(90.416)).toBe(90.42);
    // Just over the border the device keeps its own zone and no district is given.
    for (const [lat, lng] of [[23.83, 91.28], [26.73, 88.4]]) {
      const across = detectPlace(lat, lng, "Asia/Kolkata")!;
      expect(across.place).toMatchObject({ kind: "geo", tz: "Asia/Kolkata", country: "IN" });
      expect(across.place.districtId).toBeUndefined();
      expect(across.near).toEqual([]);
    }
    expect(detectPlace(51.50735, -0.12776, "Europe/London")!.place).toMatchObject({ kind: "geo", lat: 51.51, lng: -0.13, tz: "Europe/London", country: "GB" });
  });
});

describe("storage", () => {
  it("round-trips through localStorage", () => {
    expect(readStoredLocation()).toBeNull();
    const loc = locationFromDistrict(districtById("khulna")!, "district", NOW);
    expect(writeStoredLocation(loc)).toBe(true);
    expect(JSON.parse(localStorage.getItem(LOCATION_STORAGE_KEY)!)).toEqual(loc);
    expect(readStoredLocation()).toEqual(loc);
  });

  it("rejects malformed values", () => {
    for (const raw of [
      "", "{", "null", "[]",
      JSON.stringify({ v: 3, kind: "district", districtId: "dhaka", lat: 1, lng: 1, tz: "Asia/Dhaka" }),
      JSON.stringify({ v: 1, kind: "city", lat: 1, lng: 1, tz: "Asia/Dhaka", label: "X" }),
      JSON.stringify({ v: 1, kind: "district", districtId: "atlantis", lat: 1, lng: 1, tz: "Asia/Dhaka" }),
      JSON.stringify({ v: 1, kind: "district", lat: 1, lng: 1, tz: "Asia/Dhaka" }),
      JSON.stringify({ v: 1, kind: "geo", lat: 200, lng: 1, tz: "Asia/Dhaka" }),
      JSON.stringify({ v: 1, kind: "geo", lat: 1, lng: 1 }),
      JSON.stringify({ v: 1, kind: "geo", lat: 1, lng: 1, tz: "Not/AZone" }),
    ]) {
      expect(parseStoredLocation(raw)).toBeNull();
    }
    // Over-precise stored coordinates are coarsened on read.
    expect(parseStoredLocation(JSON.stringify({ v: 1, kind: "geo", lat: 51.50735, lng: -0.12776, tz: "Europe/London" })))
      .toMatchObject({ lat: 51.51, lng: -0.13 });
  });
});

describe("v1 -> v2 migration and calculation params", () => {
  it("migrates a v1 district to BD with Karachi + Hanafi", () => {
    const raw = JSON.stringify({ v: 1, kind: "district", districtId: "sylhet", lat: 24.9, lng: 91.87, tz: "Asia/Dhaka", savedAt: "x" });
    expect(parseStoredLocation(raw)).toEqual({
      v: 2, kind: "district", districtId: "sylhet", lat: 24.9, lng: 91.87, tz: "Asia/Dhaka", country: "BD", method: 1, school: 1, savedAt: "x",
    });
  });

  it("migrates a v1 device position abroad from its zone, labelled with the zone's city", () => {
    const loc = parseStoredLocation(JSON.stringify({ v: 1, kind: "geo", lat: 41.88, lng: -87.63, tz: "America/Chicago" }));
    expect(loc).toMatchObject({ v: 2, country: "US", method: 2, school: 0, label: "Chicago" });
    const london = parseStoredLocation(JSON.stringify({ v: 1, kind: "geo", lat: 51.5, lng: -0.13, tz: "Europe/London" }));
    expect(london).toMatchObject({ country: "GB", method: 3, school: 0 });
  });

  it("keeps a v2 user's own method and school, and drops invalid ones", () => {
    const base = { v: 2, kind: "city", lat: 13.75, lng: 100.5, tz: "Asia/Bangkok", label: "Bangkok", country: "TH" };
    expect(parseStoredLocation(JSON.stringify({ ...base, method: 1, school: 1 }))).toMatchObject({ method: 1, school: 1 });
    expect(parseStoredLocation(JSON.stringify({ ...base, method: 99, school: 7 }))).toMatchObject({ method: 3, school: 0 });
  });

  it("a searched city stores 2-decimal coordinates, zone, label, country and its default method", () => {
    expect(locationFromCity({ name: "Chicago", country_code: "US", latitude: 41.85003, longitude: -87.65005, timezone: "America/Chicago" }, NOW)).toEqual({
      v: 2, kind: "city", lat: 41.85, lng: -87.65, tz: "America/Chicago", label: "Chicago", country: "US", method: 2, school: 0, savedAt: NOW.toISOString(),
    });
    expect(locationFromCity({ name: "X", latitude: 1, longitude: 1, timezone: "Not/AZone" })).toBeNull();
  });

  it("request params: Bangladesh sends Karachi + Hanafi; the Hijri adjustment only when set", () => {
    const bd = locationFromDistrict(districtById("dhaka")!, "district", NOW);
    expect(calcRequestParams(bd, 0)).toEqual({ cc: "BD", method: "1", school: "1" });
    expect(calcRequestParams(null, -1)).toEqual({ hadj: "-1" });
    writeHijriAdjust(2);
    expect(readHijriAdjust()).toBe(2);
    writeHijriAdjust(0);
    expect(readHijriAdjust()).toBe(0);
  });
});

describe("minute corrections", () => {
  const bd = locationFromDistrict(districtById("dhaka")!, "district", NOW);

  it("are kept with the place, never sent to the server, and dropped when malformed", () => {
    writeStoredLocation({ ...bd, adjust: { maghrib: 2 } });
    expect(readStoredLocation()?.adjust).toEqual({ maghrib: 2 });
    expect(calcRequestParams(readStoredLocation(), 0)).toEqual({ cc: "BD", method: "1", school: "1" });
    expect(parseStoredLocation(JSON.stringify({ ...bd, adjust: { maghrib: 99, fajr: "2" } }))).not.toHaveProperty("adjust");
  });

  it("start from zero again at another place", () => {
    expect(locationFromDistrict(districtById("sylhet")!)).not.toHaveProperty("adjust");
  });
});

describe("time zones and request parameters", () => {
  it("validates IANA zones", () => {
    expect(isValidTimeZone("Asia/Dhaka")).toBe(true);
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });

  it("storedRequestLocation gives the stored coords and zone, or null", () => {
    expect(storedRequestLocation()).toBeNull();
    writeStoredLocation(locationFromDistrict(districtById("rangpur")!, "district", NOW));
    expect(storedRequestLocation()).toEqual({ tz: "Asia/Dhaka", lat: 25.74, lng: 89.25 });
  });
});

describe("onboarding gate", () => {
  it("anyone without a place is asked for it, signed in or not: a default city's times can be hours off", () => {
    localStorage.clear();
    document.cookie = "__client_uat=1730600000; path=/";
    expect(needsOnboarding()).toBe(true);
    document.cookie = "__client_uat=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    expect(needsOnboarding()).toBe(true);
    writeStoredLocation(defaultLocation());
    expect(needsOnboarding()).toBe(false);
    localStorage.clear();
  });

  it("reads Clerk's __client_uat cookie", () => {
    expect(signedInFromCookie("")).toBe(false);
    expect(signedInFromCookie("__client_uat=0; __clerk_db_jwt=dvb_fake")).toBe(false);
    expect(signedInFromCookie("a=1; __client_uat=1730600000")).toBe(true);
    expect(signedInFromCookie("x__client_uat=1730600000")).toBe(false);
  });
});
