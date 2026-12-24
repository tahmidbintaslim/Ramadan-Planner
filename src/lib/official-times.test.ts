import { describe, expect, it } from "vitest";
import { DISTRICTS, districtById } from "./districts";
import { IFB_1448 } from "./ifb-1448";
import { localDay } from "./local-prayer-times";
import { officialTimes } from "./official-times";

const BD = { country: "BD" };
const DAYS = Array.from({ length: 30 }, (_, i) =>
  new Date(Date.UTC(2027, 1, 9 + i)).toISOString().slice(0, 10).split("-").reverse().join("-"),
);
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const at = (id: string, date: string, calc = BD) => {
  const d = districtById(id)!;
  return officialTimes(d.lat, d.lng, date, calc);
};

describe("official Islamic Foundation times", () => {
  it("reads the published rows", () => {
    expect(at("dhaka", "09-02-2027")).toEqual({ sehri: "05:18", fajr: "05:21", iftar: "17:52", maghrib: "17:52" });
    expect(at("dhaka", "10-03-2027")).toEqual({ sehri: "04:57", fajr: "05:00", iftar: "18:07", maghrib: "18:07" });
    expect(at("sylhet", "09-02-2027")).toMatchObject({ sehri: "05:11", iftar: "17:44" });
  });

  it("covers all 64 districts and 30 days, within 3 minutes of the astronomical calculation", () => {
    // Two districts at the same rounded coordinates would share one table.
    expect(new Set(DISTRICTS.map((d) => `${d.lat.toFixed(2)},${d.lng.toFixed(2)}`)).size).toBe(64);
    expect(Object.keys(IFB_1448).sort()).toEqual(DISTRICTS.map((d) => d.id).sort());
    for (const d of DISTRICTS) {
      for (const date of DAYS) {
        const official = officialTimes(d.lat, d.lng, date, BD)!;
        const local = localDay(d.lat, d.lng, date, "Asia/Dhaka", BD);
        for (const k of ["sehri", "fajr", "iftar"] as const) {
          expect(Math.abs(minutes(official[k]) - minutes(local[k])), `${d.id} ${date} ${k}`).toBeLessThanOrEqual(3);
        }
        expect(official.sehri < official.fajr).toBe(true);
      }
    }
  });

  it("is silent outside the table, outside a district, and for another method", () => {
    expect(at("dhaka", "08-02-2027")).toBeNull();
    expect(at("dhaka", "11-03-2027")).toBeNull();
    expect(at("dhaka", "09-02-2028")).toBeNull();
    expect(officialTimes(23.7, 90.3, "09-02-2027", BD)).toBeNull();
    expect(at("dhaka", "09-02-2027", { country: "BD", method: 3 } as typeof BD)).toBeNull();
    expect(at("dhaka", "09-02-2027", { country: "IN" })).toBeNull();
  });
});
