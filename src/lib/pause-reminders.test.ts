// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReminderRuleDTO } from "@/actions/planner-schemas";

const api = vi.hoisted(() => ({ listReminderRulesAction: vi.fn(), updateReminderRuleAction: vi.fn() }));
vi.mock("@/actions/planner", () => api);

import { readGuestReminderRules, resetGuestReminderStoreForTests, writeGuestReminderRules } from "./guest-reminders";
import { writePause } from "./pause";
import { movePausedReminder, PAUSED_REMINDERS_KEY, pausedRemindersStatus, syncPausedReminders } from "./pause-reminders";

const rule = (id: string, type: ReminderRuleDTO["type"], enabled = true): ReminderRuleDTO => ({ id, type, label: "", offsetMinutes: -15, channels: ["push"], enabled });
const RULES = [rule("a", "asr"), rule("b", "fajr", false), rule("c", "iftar"), rule("d", "tahajjud")];
const on = (rules: ReminderRuleDTO[]) => rules.filter((r) => r.enabled).map((r) => r.id);
const set = (paused: boolean, isGuest: boolean) => {
  writePause({ paused, fasts: 0 });
  return syncPausedReminders(isGuest);
};

let server: ReminderRuleDTO[];
const save = async (r: ReminderRuleDTO) => {
  server = server.map((x) => (x.id === r.id ? r : x));
  return { ok: true, data: r };
};
beforeEach(() => {
  localStorage.clear();
  resetGuestReminderStoreForTests();
  vi.resetAllMocks();
  server = RULES.map((r) => ({ ...r }));
  api.listReminderRulesAction.mockImplementation(async () => ({ ok: true, data: server }));
  api.updateReminderRuleAction.mockImplementation(save);
});

describe("a pause and the prayer reminders", () => {
  it("guest: the prayer reminders that were on go off and come back; sehri and iftar stay", async () => {
    writeGuestReminderRules(RULES);
    expect(await set(true, true)).toBe(true);
    expect(on(readGuestReminderRules())).toEqual(["c"]);
    expect(await set(false, true)).toBe(true);
    expect(on(readGuestReminderRules())).toEqual(["a", "c", "d"]);
    expect(localStorage.getItem(PAUSED_REMINDERS_KEY)).toBeNull();
  });

  it("signed in: a resume that fails halfway is reported, and the next run finishes it", async () => {
    await set(true, false);
    expect(on(server)).toEqual(["c"]);
    api.updateReminderRuleAction.mockImplementation(async (r: ReminderRuleDTO) => (r.id === "d" ? { ok: false, error: "x" } : save(r)));
    expect(await set(false, false)).toBe(false);
    await vi.waitFor(() => expect(pausedRemindersStatus(false)).toBe("failed"));
    api.updateReminderRuleAction.mockImplementation(save);
    expect(await syncPausedReminders(false)).toBe(true);
    expect(on(server)).toEqual(["a", "c", "d"]);
  });

  it("signed in: a pause made offline is finished later", async () => {
    api.listReminderRulesAction.mockRejectedValueOnce(new Error("offline"));
    expect(await set(true, false)).toBe(false);
    expect(on(server)).toEqual(["a", "c", "d"]);
    expect(await syncPausedReminders(false)).toBe(true);
    expect(on(server)).toEqual(["c"]);
  });

  it("a resume never overtakes a slow pause", async () => {
    api.updateReminderRuleAction.mockImplementation(async (r: ReminderRuleDTO) => {
      await new Promise((done) => setTimeout(done, r.enabled ? 0 : 30));
      return save(r);
    });
    const first = set(true, false);
    await new Promise((done) => setTimeout(done, 10));
    await Promise.all([first, set(false, false)]);
    expect(on(server)).toEqual(["a", "c", "d"]);
  });

  it("a guest who signs in while paused: the account's reminders go quiet too, and an added one comes back under its new id", async () => {
    writeGuestReminderRules([rule("g", "isha")]);
    await set(true, true);
    expect(await syncPausedReminders(false)).toBe(true);
    expect(on(server)).toEqual(["c"]);
    server.push(rule("new", "isha", false));
    movePausedReminder("g", "new");
    await set(false, false);
    expect(on(server)).toEqual(["a", "c", "d", "new"]);
  });

  it("storage full: nothing is switched off that could not be brought back", async () => {
    writePause({ paused: true, fasts: 0 });
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(writePause({ paused: true, fasts: 1 })).toBe(false);
    expect(await syncPausedReminders(false)).toBe(false);
    full.mockRestore();
    expect(api.updateReminderRuleAction).not.toHaveBeenCalled();
  });
});
