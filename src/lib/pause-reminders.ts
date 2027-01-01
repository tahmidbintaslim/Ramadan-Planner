import type { ReminderRuleDTO } from "@/actions/planner-schemas";
import { readGuestReminderRules, writeGuestReminderRules } from "@/lib/guest-reminders";
import { PAUSE_EVENT, PAUSE_KEY, parsePause } from "@/lib/pause";

// A pause (src/lib/pause.ts) also silences the prayer reminders: the ones that were on are switched off, and exactly
// those come back afterwards. Which ones, like the pause itself, is known to this device only; the server sees a
// reminder that is off, never why. Sehri, iftar and the user's own reminders go on.
//
// The stored pause is what the user wants; the record here is what was done about it. Where they differ (offline, a
// page closed in the middle, a guest who signed in), syncPausedReminders finishes the job: on the switch itself, when
// the app opens and when the connection is back.

export const PAUSED_REMINDERS_KEY = "rp_pause_reminders";
/** Sent when a run ended, so an open list reads the rules again. */
export const REMINDERS_CHANGED_EVENT = "rp:reminders-changed";

type Scope = "guest" | "account";
interface Done {
  /** The reminders to bring back. */
  ids: string[];
  /** Whose reminders are off; absent while that is not finished. */
  applied?: Scope;
}

const PRAYERS: ReadonlySet<string> = new Set(["fajr", "dhuhr", "asr", "maghrib", "isha", "taraweeh", "tahajjud"]);

const isPaused = () => {
  try {
    return parsePause(localStorage.getItem(PAUSE_KEY)).paused;
  } catch {
    return false;
  }
};

function readDone(): Done | null {
  try {
    const v = JSON.parse(localStorage.getItem(PAUSED_REMINDERS_KEY) ?? "null") as Partial<Done> | null;
    return Array.isArray(v?.ids) ? { ids: v.ids.filter((id) => typeof id === "string"), applied: v.applied } : null;
  } catch {
    return null;
  }
}

/** Throws when storage is full or blocked: nothing may be switched off that could not be brought back. */
const writeDone = (done: Done) => localStorage.setItem(PAUSED_REMINDERS_KEY, JSON.stringify(done));

const scopeOf = (isGuest: boolean): Scope => (isGuest ? "guest" : "account");

function outOfSync(scope: Scope): boolean {
  const done = readDone();
  return isPaused() ? done?.applied !== scope : done !== null;
}

/** A guest's reminder became an account's reminder: the pause follows it to its new id. */
export function movePausedReminder(from: string, to: string): void {
  const done = readDone();
  if (done?.ids.includes(from)) writeDone({ ...done, ids: [...new Set(done.ids.map((id) => (id === from ? to : id)))] });
}

async function pause(scope: Scope): Promise<void> {
  const on = (rules: readonly ReminderRuleDTO[]) => rules.filter((r) => r.enabled && PRAYERS.has(r.type));
  // Written before anything is switched off: a page closed in between still knows what to bring back.
  const remember = (rules: ReminderRuleDTO[], applied?: Scope) =>
    writeDone({ ids: [...new Set([...(readDone()?.ids ?? []), ...rules.map((r) => r.id)])], applied });

  if (scope === "guest") {
    const rules = on(readGuestReminderRules());
    remember(rules, scope);
    writeGuestReminderRules((prev) => prev.map((r) => (rules.some((x) => x.id === r.id) ? { ...r, enabled: false } : r)));
    return;
  }
  const rules = on(await accountRules());
  remember(rules);
  await saveAll(rules.map((r) => ({ ...r, enabled: false })));
  remember([], scope);
}

async function resume(scope: Scope): Promise<void> {
  const ids = readDone()?.ids ?? [];
  const off = (r: ReminderRuleDTO) => !r.enabled && ids.includes(r.id);
  // Also signed in: reminders this device kept from before the sign-in may still wait to be added to the account.
  if (readGuestReminderRules().some(off)) writeGuestReminderRules((prev) => prev.map((r) => (off(r) ? { ...r, enabled: true } : r)));
  if (scope === "account" && ids.length > 0) await saveAll((await accountRules()).filter(off).map((r) => ({ ...r, enabled: true })));
  localStorage.removeItem(PAUSED_REMINDERS_KEY);
}

async function accountRules(): Promise<ReminderRuleDTO[]> {
  const { listReminderRulesAction } = await import("@/actions/planner");
  const res = await listReminderRulesAction();
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

async function saveAll(rules: ReminderRuleDTO[]): Promise<void> {
  const { updateReminderRuleAction } = await import("@/actions/planner");
  const saved = await Promise.allSettled(rules.map((r) => updateReminderRuleAction(r)));
  if (!saved.every((r) => r.status === "fulfilled" && r.value.ok)) throw new Error("reminders not saved");
}

let running = 0;
let last: Promise<unknown> = Promise.resolve();

/**
 * Makes the reminders follow the pause. One run at a time, across tabs too where the browser has locks, and each run
 * reads the pause afresh: a quick "resume" never overtakes the "pause" before it. False when it could not finish.
 */
export function syncPausedReminders(isGuest: boolean): Promise<boolean> {
  const scope = scopeOf(isGuest);
  const run = async () => {
    try {
      if (outOfSync(scope)) await (isPaused() ? pause(scope) : resume(scope));
      return !outOfSync(scope);
    } catch {
      return false;
    }
  };
  running += 1;
  window.dispatchEvent(new Event(PAUSE_EVENT));
  const result = last.then(async () => (navigator.locks ? navigator.locks.request("rp-pause-reminders", run) : run()));
  last = result.catch(() => {}).then(() => {
    running -= 1;
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
  });
  return result;
}

export const pausedRemindersStatus = (isGuest: boolean): "busy" | "failed" | "ok" =>
  running > 0 ? "busy" : outOfSync(scopeOf(isGuest)) ? "failed" : "ok";

export function subscribePausedReminders(onChange: () => void): () => void {
  const events = [PAUSE_EVENT, REMINDERS_CHANGED_EVENT, "storage"];
  for (const e of events) window.addEventListener(e, onChange);
  return () => events.forEach((e) => window.removeEventListener(e, onChange));
}
