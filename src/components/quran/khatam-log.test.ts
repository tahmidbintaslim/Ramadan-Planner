// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { toggleJuz } from "@/lib/khatam";

const api = vi.hoisted(() => ({ getDailyLogAction: vi.fn(), saveDailyLogAction: vi.fn() }));
vi.mock("@/actions/planner", () => api);
import { logJuzToday } from "./khatam-log";

const TODAY = "2027-02-20";
const log = (para: string) => ({ ok: true, data: { quran: { para, surah: "ইয়াসিন", ayah: "3", pages: "2" } } });
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  api.saveDailyLogAction.mockResolvedValue({ ok: true });
});
const saved = () => api.saveDailyLogAction.mock.calls.map(([p]) => p.quran);

it("notes today's highest juz and keeps the rest of the day's Quran entry", async () => {
  api.getDailyLogAction.mockResolvedValue(log(""));
  toggleJuz(5, TODAY);
  toggleJuz(4, TODAY);
  await logJuzToday(4, 12, TODAY);
  expect(api.saveDailyLogAction).toHaveBeenCalledWith({ day: 12, logDate: TODAY, quran: { para: "5", surah: "ইয়াসিন", ayah: "3", pages: "2" } });
});

it("unmarking clears the juz it noted, but never a para from another device", async () => {
  api.getDailyLogAction.mockResolvedValue(log("5"));
  await logJuzToday(5, 12, TODAY);
  expect(saved().map((q) => q.para)).toEqual([""]);
  api.getDailyLogAction.mockResolvedValue(log("9"));
  await logJuzToday(5, 12, TODAY);
  expect(saved()).toHaveLength(1);
});

it("never saves over a log it could not read, and later marks still save", async () => {
  toggleJuz(1, TODAY);
  api.getDailyLogAction.mockResolvedValueOnce({ ok: false }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(log(""));
  await logJuzToday(1, 12, TODAY);
  await logJuzToday(1, 12, TODAY);
  expect(saved()).toEqual([]);
  await logJuzToday(1, 12, TODAY);
  expect(saved()).toHaveLength(1);
});
