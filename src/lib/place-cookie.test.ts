// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { writeClockFormat } from "./clock-format";
import { districtById } from "./districts";
import { PLACE_COOKIE, parsePlaceCookie, placeCookieValue, watchPlaceCookie } from "./place-cookie";
import { clearPersonalDeviceData } from "./sign-out-cleanup";
import { LOCATION_STORAGE_KEY, locationFromCity, locationFromCoords, locationFromDistrict, writeHijriAdjust, writeStoredLocation } from "./user-location";

const sylhet = locationFromDistrict(districtById("sylhet")!);
const london = locationFromCity({ name: "London", country_code: "GB", latitude: 51.5074, longitude: -0.1278, timezone: "Europe/London" })!;
const gps = locationFromCoords(23.7, 90.4, "Asia/Dhaka");

const cookie = () => {
  const m = new RegExp(`(?:^|; )${PLACE_COOKIE}=([^;]*)`).exec(document.cookie);
  return m ? decodeURIComponent(m[1]) : null;
};
const broken = (patch: object) => parsePlaceCookie(JSON.stringify({ ...JSON.parse(placeCookieValue(london, 0, "12h")!), ...patch }));

let stop = () => {};
afterEach(() => {
  stop();
  localStorage.clear();
  document.cookie = `${PLACE_COOKIE}=; path=/; max-age=0`;
});

describe("the place cookie's value", () => {
  it("round-trips a district and a listed city with the request's settings", () => {
    expect(parsePlaceCookie(placeCookieValue({ ...sylhet, school: 0 }, -1, "24h"))).toEqual({
      place: { ...sylhet, school: 0, savedAt: "" }, hijriAdjust: -1, clock: "24h",
    });
    expect(parsePlaceCookie(placeCookieValue(london, 0, "12h"))?.place).toMatchObject({ kind: "city", label: "London", tz: "Europe/London", method: london.method });
  });

  it("keeps the visitor's minute corrections, within their limits", () => {
    const adjust = { fajr: 2, maghrib: -1 };
    for (const place of [sylhet, london]) expect(parsePlaceCookie(placeCookieValue({ ...place, adjust }, 0, "12h"))?.place.adjust).toEqual(adjust);
    expect(broken({ adjust: { fajr: 500, isha: "<b>" } })?.place.adjust).toBeUndefined();
  });

  it("never holds a device position", () => {
    expect(gps.kind).toBe("geo");
    expect(placeCookieValue(gps, 0, "12h")).toBeNull();
    expect(placeCookieValue(null, 0, "12h")).toBeNull();
    expect(broken({ kind: "geo" })).toBeNull();
  });

  it("rejects or neutralises anything malformed", () => {
    for (const raw of [undefined, "", "x", "null", "[]", "1", '{"v":2}', `{"v":2,"x":"${"a".repeat(2000)}"}`]) expect(parsePlaceCookie(raw)).toBeNull();
    expect(broken({ tz: "Mars/Base" })).toBeNull();
    expect(broken({ lat: 91 })).toBeNull();
    expect(broken({ lat: "51.5" })).toBeNull();
    expect(broken({ hijriAdjust: 9, clock: "<b>" })).toMatchObject({ hijriAdjust: 0, clock: "12h" });
    expect(broken({ method: 777 })?.place.method).toBe(london.method);
    // A district's coordinates and zone are ours, whatever the cookie says.
    const moved = parsePlaceCookie(JSON.stringify({ ...sylhet, lat: 1, lng: 2, tz: "Europe/London" }));
    expect(moved?.place).toMatchObject({ lat: sylhet.lat, lng: sylhet.lng, tz: "Asia/Dhaka" });
  });
});

describe("watchPlaceCookie", () => {
  it("gives a returning visitor the cookie and follows every change", () => {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(sylhet));
    stop = watchPlaceCookie();
    expect(parsePlaceCookie(cookie())?.place.districtId).toBe("sylhet");
    writeStoredLocation(london);
    writeHijriAdjust(1);
    writeClockFormat("24h");
    expect(parsePlaceCookie(cookie())).toMatchObject({ place: { label: "London" }, hijriAdjust: 1, clock: "24h" });
    writeStoredLocation(gps);
    expect(cookie()).toBeNull();
  });

  it("drops a cookie whose stored place is gone", () => {
    document.cookie = `${PLACE_COOKIE}=${encodeURIComponent(placeCookieValue(sylhet, 0, "12h")!)}; path=/`;
    stop = watchPlaceCookie();
    expect(cookie()).toBeNull();
  });

  it("signing out clears the Hijri adjustment from the cookie and keeps the device's place", async () => {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(sylhet));
    stop = watchPlaceCookie();
    writeHijriAdjust(2);
    await clearPersonalDeviceData();
    expect(parsePlaceCookie(cookie())).toMatchObject({ place: { districtId: "sylhet" }, hijriAdjust: 0 });
  });
});
