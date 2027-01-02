import { describe, expect, it } from "vitest";
import { PRIMARY_NAV, SECONDARY_NAV, SETTINGS_HREF, WORSHIP_NAV, isNavActive } from "./nav-items";

describe("menu", () => {
  it("lists nine destinations, plus the admin one", () => {
    expect(PRIMARY_NAV.map((i) => i.href)).toEqual(["/today", "/timetable", "/plan", "/quran"]);
    expect(WORSHIP_NAV.map((i) => i.href)).toEqual(["/progress", "/duas", "/qibla", "/zakat"]);
    expect(SECONDARY_NAV.filter((i) => !i.adminOnly).map((i) => i.href)).toEqual([...WORSHIP_NAV.map((i) => i.href), "/", SETTINGS_HREF]);
  });

  it("marks the item a page without its own entry belongs to", () => {
    expect(isNavActive("/tasbih", "/duas")).toBe(true);
    expect(isNavActive("/reminders", SETTINGS_HREF)).toBe(true);
    expect(isNavActive("/support", SETTINGS_HREF)).toBe(true);
    expect(isNavActive("/sehri-iftar/sylhet", "/timetable")).toBe(true);
    expect(isNavActive("/tasbih", "/zakat")).toBe(false);
  });
});
