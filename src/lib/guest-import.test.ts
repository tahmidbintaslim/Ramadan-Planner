// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RamadanMonth } from "./ramadan-month";

const m = vi.hoisted(() => ({
  getDailyLogAction: vi.fn(),
  saveDailyLogAction: vi.fn(),
  listPlanTasksAction: vi.fn(),
  createPlanTaskAction: vi.fn(),
  updatePlanTaskAction: vi.fn(),
  listPrayerGoalsAction: vi.fn(),
  createPrayerGoalAction: vi.fn(),
  updatePrayerGoalAction: vi.fn(),
  listReminderRulesAction: vi.fn(),
  createReminderRuleAction: vi.fn(),
}));
vi.mock("@/actions/planner", () => m);
import { migrateGuestPlanList } from "./guest-plan";
import { hasGuestRecords, importGuestRecords } from "./guest-import";

const month: RamadanMonth = { year: 1448, startISO: "2027-02-09", days: 30 };
const today = "2027-02-12";
const put = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
const ok = (data: unknown) => ({ ok: true, data });

beforeEach(() => {
  localStorage.clear();
  for (const fn of Object.values(m)) fn.mockReset().mockResolvedValue(ok({ id: "new" }));
  for (const list of [m.listPlanTasksAction, m.listPrayerGoalsAction, m.listReminderRulesAction]) list.mockResolvedValue(ok([]));
  m.getDailyLogAction.mockResolvedValue(ok(null));
});

describe("guest records at first sign-in", () => {
  it("offers only what an account can keep: Ramadan days, today, plan and reminders", () => {
    expect(hasGuestRecords([month], today)).toBe(false);
    put("rp_salah_2027-01-05", { fajr: true });
    put("rp_salah_2027-02-10", { fajr: false });
    expect(hasGuestRecords([month], today)).toBe(false);
    put("rp_salah_2027-02-10", { fajr: true });
    expect(hasGuestRecords([month], today)).toBe(true);
    localStorage.clear();
    put("rp_plan_tasks", [{ id: "a", title: "দান", isDone: false, dueDate: null, sortOrder: 0 }]);
    expect(hasGuestRecords([month], today)).toBe(true);
  });

  it("fills gaps in the account's day and never replaces what is there", async () => {
    put("rp_salah_2027-02-10", { fajr: true, asr: true });
    put("rp_journal_2027-02-10", { reflection: "device", myDua: "device dua" });
    put("rp_amal_2027-02-10", ["দান"]);
    m.getDailyLogAction.mockResolvedValue(
      ok({ prayers: { isha: true, asr: false }, quran: { para: "", surah: "", ayah: "", pages: "" }, checklist: ["যিকির"], journal: { reflection: "account", myDua: "" } }),
    );
    expect(await importGuestRecords([month], today)).toBe(true);
    expect(m.saveDailyLogAction).toHaveBeenCalledExactlyOnceWith({
      day: 2,
      logDate: "2027-02-10",
      prayers: { isha: true, fajr: true, asr: true },
      checklist: ["যিকির", "দান"],
      journal: { reflection: "account\n\ndevice", myDua: "device dua" },
    });
    expect(hasGuestRecords([month], today)).toBe(false);
  });

  it("deletes nothing the account did not take: a second reading place, a journal too long to join", async () => {
    put("rp_quran_2027-02-10", { para: "3", surah: "", ayah: "", pages: "" });
    put("rp_journal_2027-02-10", { reflection: "x".repeat(4000), myDua: "" });
    put("rp_salah_2027-02-10", { fajr: true });
    m.getDailyLogAction.mockResolvedValue(
      ok({ prayers: {}, quran: { para: "", surah: "2", ayah: "", pages: "" }, checklist: [], journal: { reflection: "y".repeat(4000), myDua: "" } }),
    );
    expect(await importGuestRecords([month], today)).toBe(false);
    expect(m.saveDailyLogAction).toHaveBeenCalledExactlyOnceWith({ day: 2, logDate: "2027-02-10", prayers: { fajr: true } });
    expect(localStorage.getItem("rp_salah_2027-02-10")).toBeNull();
    expect(localStorage.getItem("rp_quran_2027-02-10")).not.toBeNull();
    expect(localStorage.getItem("rp_journal_2027-02-10")).not.toBeNull();
  });

  it("a second try after a lost answer does not join the same journal text twice", async () => {
    put("rp_journal_2027-02-10", { reflection: "device", myDua: "" });
    m.getDailyLogAction.mockResolvedValue(ok({ prayers: {}, quran: {}, checklist: [], journal: { reflection: "account\n\ndevice", myDua: "" } }));
    expect(await importGuestRecords([month], today)).toBe(true);
    expect(m.saveDailyLogAction.mock.calls[0][0].journal.reflection).toBe("account\n\ndevice");
  });

  it("two runs at once add everything once, and an old dated list does not come back", async () => {
    put("rp_plan_tasks", [{ id: "a", title: "দান", isDone: false, dueDate: null, sortOrder: 0 }]);
    put("rp_plan_tasks_2027-02-11", [{ id: "a", title: "দান" }]);
    await Promise.all([importGuestRecords([month], today), importGuestRecords([month], today)]);
    expect(m.createPlanTaskAction).toHaveBeenCalledOnce();
    expect(migrateGuestPlanList("plan_tasks")).toBe(false);
  });

  it("a goal ticked today on the device stays ticked today", async () => {
    put("rp_plan_goals", [{ id: "g", title: "দরুদ", targetCount: 1, targetUnit: "times", isCompleted: true, sortOrder: 0 }]);
    put("rp_plan_item_meta_v1", { g: { doneOn: today }, s: { window: "iftar", doneOn: "2027-02-10" } });
    m.listPrayerGoalsAction.mockResolvedValue(ok([{ id: "s", title: "দরুদ", targetCount: 1, targetUnit: "times", isCompleted: true, sortOrder: 0 }]));
    await importGuestRecords([month], today);
    expect(JSON.parse(localStorage.getItem("rp_plan_item_meta_v1")!).s).toEqual({ window: "iftar", doneOn: today });
  });

  it("adds the khatam's days, offers them once and keeps the marks", async () => {
    put("rp_quran_khatam", { 1: "2027-02-10", 2: "2027-02-10", 3: today, 4: "2027-01-05" });
    expect(hasGuestRecords([month], today)).toBe(true);
    expect(await importGuestRecords([month], today)).toBe(true);
    expect(m.saveDailyLogAction.mock.calls.map(([x]) => [x.day, x.logDate, x.quran.para])).toEqual([
      [2, "2027-02-10", "2"],
      [4, today, "3"],
    ]);
    expect(hasGuestRecords([month], today)).toBe(false);
    expect(JSON.parse(localStorage.getItem("rp_quran_khatam")!)[3]).toBe(today);
  });

  it("outside Ramadan today's entry is saved as day 1, as the trackers do", async () => {
    put("rp_salah_2026-12-26", { fajr: true });
    await importGuestRecords([month], "2026-12-26");
    expect(m.saveDailyLogAction).toHaveBeenCalledWith({ day: 1, logDate: "2026-12-26", prayers: { fajr: true } });
  });

  it("adds plan items and reminders once, with their tick and time window", async () => {
    put("rp_plan_tasks", [
      { id: "g1", title: "দান", isDone: true, dueDate: today, sortOrder: 0 },
      { id: "g2", title: "যিকির", isDone: false, dueDate: null, sortOrder: 1 },
    ]);
    put("rp_plan_item_meta_v1", { g1: { window: "iftar" } });
    put("rp_plan_goals", [{ id: "g3", title: "দরুদ", targetCount: 100, targetUnit: "times", isCompleted: false, sortOrder: 0 }]);
    const rule = { type: "iftar", label: "", offsetMinutes: -15, channels: ["push"], enabled: true };
    put("rp_reminder_rules", [{ id: "r1", ...rule }, { id: "r2", ...rule, type: "sehri" }]);
    m.listPlanTasksAction.mockResolvedValue(ok([{ id: "s", title: " যিকির ", isDone: false, dueDate: null, sortOrder: 0 }]));
    m.listReminderRulesAction.mockResolvedValue(ok([{ id: "x", ...rule }]));
    m.createPlanTaskAction.mockResolvedValue(ok({ id: "n1", title: "দান", isDone: false, dueDate: null, sortOrder: 1 }));

    expect(await importGuestRecords([month], today)).toBe(true);
    expect(m.createPlanTaskAction).toHaveBeenCalledExactlyOnceWith({ title: "দান" });
    expect(m.updatePlanTaskAction).toHaveBeenCalledExactlyOnceWith({ id: "n1", title: "দান", isDone: true, dueDate: today });
    expect(m.createPrayerGoalAction).toHaveBeenCalledExactlyOnceWith({ title: "দরুদ", targetCount: 100, targetUnit: "times" });
    expect(m.createReminderRuleAction).toHaveBeenCalledExactlyOnceWith({ ...rule, type: "sehri" });
    expect(JSON.parse(localStorage.getItem("rp_plan_item_meta_v1")!).n1).toEqual({ window: "iftar" });
    expect(hasGuestRecords([month], today)).toBe(false);
  });

  it("keeps on the device whatever was not saved", async () => {
    put("rp_salah_2027-02-10", { fajr: true });
    put("rp_salah_2027-02-11", { fajr: true });
    put("rp_plan_tasks", [{ id: "a", title: "দান", isDone: false, dueDate: null, sortOrder: 0 }]);
    m.saveDailyLogAction.mockImplementation(async (x: { day: number }) => (x.day === 3 ? { ok: false, error: "save_failed" } : ok({})));
    m.listPlanTasksAction.mockResolvedValue({ ok: false, error: "request_failed" });
    expect(await importGuestRecords([month], today)).toBe(false);
    expect(localStorage.getItem("rp_salah_2027-02-10")).toBeNull();
    expect(localStorage.getItem("rp_salah_2027-02-11")).not.toBeNull();
    expect(localStorage.getItem("rp_plan_tasks")).toContain("দান");
    expect(m.createPlanTaskAction).not.toHaveBeenCalled();
  });
});
