// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { DAY_RECORDS_EVENT, EMPTY_DAY, readGuestDay, withAmal, writeGuestDay } from "./day-records";

beforeEach(() => localStorage.clear());

it("reads what the trackers wrote for one date, and nothing from another year's", () => {
  localStorage.setItem("rp_salah_2027-02-10", JSON.stringify({ fajr: true }));
  localStorage.setItem("rp_quran_2027-02-10", JSON.stringify({ para: "2", surah: "", ayah: "", pages: 4 }));
  localStorage.setItem("rp_salah_2026-02-20", JSON.stringify({ isha: true }));
  expect(readGuestDay("2027-02-10")).toEqual({ ...EMPTY_DAY, prayers: { fajr: true }, quran: { ...EMPTY_DAY.quran, para: "2" } });
  expect(readGuestDay("2027-02-20")).toEqual(EMPTY_DAY);
});

it("survives broken storage", () => {
  for (const k of ["salah", "quran", "journal", "amal"]) localStorage.setItem(`rp_${k}_2027-02-10`, k === "salah" ? "{" : "3");
  expect(readGuestDay("2027-02-10")).toEqual(EMPTY_DAY);
});

it("writes only the given parts and tells the other screens", () => {
  const heard = vi.fn();
  window.addEventListener(DAY_RECORDS_EVENT, heard);
  writeGuestDay("2099-02-10", { amal: withAmal(["ক"], "খ", true) });
  expect(readGuestDay("2099-02-10").amal).toEqual(["ক", "খ"]);
  expect(localStorage.getItem("rp_salah_2099-02-10")).toBeNull();
  expect(heard).toHaveBeenCalledTimes(1);
  expect(withAmal(["ক", "খ"], "ক", false)).toEqual(["খ"]);
  expect(withAmal(["ক"], "ক", true)).toEqual(["ক"]);
});
