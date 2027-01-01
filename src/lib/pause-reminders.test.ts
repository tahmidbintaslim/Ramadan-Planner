// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReminderRuleDTO } from "@/actions/planner-schemas";

const api = vi.hoisted(() => ({ listReminderRulesAction: vi.fn(), updateReminderRuleAction: vi.fn() }));
vi.mock("@/actions/planner", () => api);

import { readGuestReminderRules, resetGuestReminderStoreForTests, writeGuestReminderRules } from "./guest-reminders";
import { PAUSED_REMINDERS_KEY, setRemindersPaused } from "./pause-reminders";

const rule = (id: string, type: ReminderRuleDTO["type"], enabled = true): ReminderRuleDTO => ({ id, type, label: "", offsetMinutes: -15, channels: ["push"], enabled });
const RULES = [rule("a", "asr"), rule("b", "fajr", false), rule("c", "iftar"), rule("d", "tahajjud")];
const on = (rules: ReminderRuleDTO[]) => rules.filter((r) => r.enabled).map((r) => r.id);

beforeEach(() => {
  localStorage.clear();
  resetGuestReminderStoreForTests();
  vi.resetAllMocks();
});

describe("a pause and the prayer reminders", () => {
  it("guest: the prayer reminders that were on go off and come back; sehri and iftar stay", async () => {
    writeGuestReminderRules(RULES);
    expect(await setRemindersPaused(true, true)).toBe(true);
    expect(on(readGuestReminderRules())).toEqual(["c"]);
    expect(await setRemindersPaused(false, true)).toBe(true);
    expect(on(readGuestReminderRules())).toEqual(["a", "c", "d"]);
    expect(localStorage.getItem(PAUSED_REMINDERS_KEY)).toBeNull();
  });

  it("pausing twice still remembers the first ones", async () => {
    writeGuestReminderRules(RULES);
    await setRemindersPaused(true, true);
    await setRemindersPaused(true, true);
    await setRemindersPaused(false, true);
    expect(on(readGuestReminderRules())).toEqual(["a", "c", "d"]);
  });

  it("signed in: a save that fails is reported, and the next try finishes the job", async () => {
    let server = RULES.map((r) => ({ ...r }));
    api.listReminderRulesAction.mockImplementation(async () => ({ ok: true, data: server }));
    const save = async (r: ReminderRuleDTO) => {
      server = server.map((x) => (x.id === r.id ? r : x));
      return { ok: true, data: r };
    };
    api.updateReminderRuleAction.mockImplementation(save);
    await setRemindersPaused(true, false);
    expect(on(server)).toEqual(["c"]);

    api.updateReminderRuleAction.mockImplementation(async (r: ReminderRuleDTO) => (r.id === "d" ? { ok: false, error: "x" } : save(r)));
    expect(await setRemindersPaused(false, false)).toBe(false);
    expect(on(server)).toEqual(["a", "c"]);
    api.updateReminderRuleAction.mockImplementation(save);
    expect(await setRemindersPaused(false, false)).toBe(true);
    expect(on(server)).toEqual(["a", "c", "d"]);
  });

  it("signed in: offline is a failure, never a silent success", async () => {
    api.listReminderRulesAction.mockRejectedValue(new Error("offline"));
    expect(await setRemindersPaused(true, false)).toBe(false);
  });
});
