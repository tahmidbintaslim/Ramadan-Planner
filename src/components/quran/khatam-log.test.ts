// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { resetKhatam, toggleJuz } from "@/lib/khatam";

const api = vi.hoisted(() => ({ getDailyLogAction: vi.fn(), saveDailyLogAction: vi.fn() }));
vi.mock("@/actions/planner", () => api);
import { claimKhatamDay, syncKhatamLog, unclaimedKhatamDates } from "./khatam-log";

const MONTHS = [{ year: 1448, startISO: "2027-02-09", days: 30 }];
const [MON, TUE] = ["2027-02-15", "2027-02-16"]; // roza 7 and 8
const rest = { surah: "ইয়াসিন", ayah: "3", pages: "2" };
let account: Record<string, string>;
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  account = {};
  api.getDailyLogAction.mockImplementation(async (_day: number, date: string) => ({ ok: true, data: { quran: { para: account[date] ?? "", ...rest } } }));
  api.saveDailyLogAction.mockImplementation(async (p: { logDate: string; quran: { para: string } }) => {
    account[p.logDate] = p.quran.para;
    return { ok: true };
  });
});
/** A tap by a signed-in user, as KhatamCard does it. */
const tap = (juz: number, today: string) => {
  claimKhatamDay(toggleJuz(juz, today));
  return syncKhatamLog(MONTHS, today);
};

it("notes the day's highest juz and keeps the rest of the day's Quran entry", async () => {
  await tap(5, MON);
  await tap(4, MON);
  expect(api.saveDailyLogAction).toHaveBeenCalledExactlyOnceWith({ day: 7, logDate: MON, quran: { para: "5", ...rest } });
});

it("unmarking clears the juz it noted, also on a later day", async () => {
  await tap(5, MON);
  await tap(5, TUE);
  expect(account).toEqual({ [MON]: "" });
});

it("a higher para from another device stays, when marking and when unmarking", async () => {
  account[MON] = "৮";
  await tap(3, MON);
  await tap(3, MON);
  expect(account).toEqual({ [MON]: "৮" });
  await tap(9, MON);
  expect(account).toEqual({ [MON]: "9" });
});

it("a mark that could not be saved is sent the next time, also on a later day", async () => {
  api.getDailyLogAction.mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error("offline"));
  expect(await tap(1, MON)).toBe(false);
  expect(await syncKhatamLog(MONTHS, MON)).toBe(false);
  api.saveDailyLogAction.mockResolvedValueOnce({ ok: false });
  expect(await syncKhatamLog(MONTHS, TUE)).toBe(false);
  expect(account).toEqual({});
  expect(await syncKhatamLog(MONTHS, TUE)).toBe(true);
  expect(account).toEqual({ [MON]: "1" });
  api.getDailyLogAction.mockClear();
  await syncKhatamLog(MONTHS, TUE);
  expect(api.getDailyLogAction).not.toHaveBeenCalled();
});

it("a guest's marks wait for consent, and a new khatam leaves the noted days alone", async () => {
  toggleJuz(2, MON);
  await syncKhatamLog(MONTHS, MON);
  expect(account).toEqual({});
  expect(unclaimedKhatamDates()).toEqual([MON]);
  claimKhatamDay(MON);
  await syncKhatamLog(MONTHS, MON);
  expect(unclaimedKhatamDates()).toEqual([]);
  resetKhatam();
  await syncKhatamLog(MONTHS, MON);
  expect(account).toEqual({ [MON]: "2" });
});

it("outside Ramadan only today has a place in the account, as day 1", async () => {
  await tap(1, "2027-01-05");
  expect(api.saveDailyLogAction).toHaveBeenCalledWith(expect.objectContaining({ day: 1, logDate: "2027-01-05" }));
  claimKhatamDay(toggleJuz(2, "2027-01-04"));
  api.getDailyLogAction.mockClear();
  expect(await syncKhatamLog(MONTHS, "2027-01-05")).toBe(true);
  expect(api.getDailyLogAction).not.toHaveBeenCalled();
});
