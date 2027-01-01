import type { ReminderRuleDTO } from "@/actions/planner-schemas";
import { readGuestReminderRules, writeGuestReminderRules } from "@/lib/guest-reminders";

// A pause (src/lib/pause.ts) also silences the prayer reminders: the ones that were on are switched off, and exactly
// those come back afterwards. Which ones, like the pause itself, is known to this device only; the server sees a
// reminder that is off, never why. Sehri, iftar and the user's own reminders go on.

export const PAUSED_REMINDERS_KEY = "rp_pause_reminders";
/** Sent when the rules changed here, so an open list reads them again. */
export const REMINDERS_CHANGED_EVENT = "rp:reminders-changed";

const PRAYERS: ReadonlySet<string> = new Set(["fajr", "dhuhr", "asr", "maghrib", "isha", "taraweeh", "tahajjud"]);

function remembered(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(PAUSED_REMINDERS_KEY) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function remember(ids: string[]): void {
  try {
    if (ids.length > 0) localStorage.setItem(PAUSED_REMINDERS_KEY, JSON.stringify(ids));
    else localStorage.removeItem(PAUSED_REMINDERS_KEY);
  } catch {
    // Storage blocked: the pause itself is not kept either.
  }
}

/** Switches the prayer reminders off for a pause, or the same ones on again. False when some could not be saved. */
export async function setRemindersPaused(paused: boolean, isGuest: boolean): Promise<boolean> {
  const ids = remembered();
  const change = (rules: readonly ReminderRuleDTO[]) =>
    rules.filter((r) => (paused ? r.enabled && PRAYERS.has(r.type) : !r.enabled && ids.includes(r.id)));

  if (isGuest) {
    const changed = change(readGuestReminderRules()).map((r) => r.id);
    remember(paused ? [...new Set([...ids, ...changed])] : []);
    writeGuestReminderRules((prev) => prev.map((r) => (changed.includes(r.id) ? { ...r, enabled: !paused } : r)));
    return true;
  }

  if (!paused && ids.length === 0) return true;
  try {
    const { listReminderRulesAction, updateReminderRuleAction } = await import("@/actions/planner");
    const list = await listReminderRulesAction();
    if (!list.ok) return false;
    const changed = change(list.data);
    // Remembered before the saves: a page closed in between still knows what to bring back.
    if (paused) remember([...new Set([...ids, ...changed.map((r) => r.id)])]);
    const saved = await Promise.all(changed.map((r) => updateReminderRuleAction({ ...r, enabled: !paused }).then((res) => res.ok, () => false)));
    if (!paused) remember(changed.filter((_, i) => !saved[i]).map((r) => r.id));
    return saved.every(Boolean);
  } catch {
    return false;
  } finally {
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
  }
}
