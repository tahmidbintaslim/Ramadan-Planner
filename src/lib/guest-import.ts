// What someone kept as a guest, added to their account when they sign in and say yes (GuestImportCard). It uses the
// same server functions as the screens. Each part leaves the device only after the account has it, so a lost connection
// costs nothing and a second try goes on from there. What the account has stays: gaps are filled, journal texts joined.
import { movePausedReminder } from "@/lib/pause-reminders";
import {
  createPlanTaskAction,
  createPrayerGoalAction,
  createReminderRuleAction,
  getDailyLogAction,
  listPlanTasksAction,
  listPrayerGoalsAction,
  listReminderRulesAction,
  saveDailyLogAction,
  updatePlanTaskAction,
  updatePrayerGoalAction,
  type PlanTaskDTO,
  type PrayerGoalDTO,
} from "@/actions/planner";
import { claimKhatamDay, syncKhatamLog, unclaimedKhatamDates } from "@/components/quran/khatam-log";
import { PLAN_ITEM_META_KEY, type ItemNotes } from "@/components/plan/plan-item-meta";
import { EMPTY_DAY, readGuestDay, type DayRecord } from "@/lib/day-records";
import { GUEST_PLAN_GOALS_KEY, GUEST_PLAN_TASKS_KEY } from "@/lib/guest-plan";
import { GUEST_REMINDER_RULES_KEY, readGuestReminderRules } from "@/lib/guest-reminders";
import { CHECKLIST_MAX_ITEMS, JOURNAL_MAX } from "@/lib/planner-limits";
import { logDayOfDate, type RamadanMonth } from "@/lib/ramadan-month";

const DAY_KEY = /^rp_(?:salah|quran|amal|journal)_(\d{4}-\d{2}-\d{2})$/;
const anyText = (o: Record<string, string>) => Object.values(o).some((v) => v.trim() !== "");
const titleKey = (a: string) => a.trim().toLowerCase();

function storedList<T>(key: string): T[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(`rp_${key}`) ?? "[]");
    return Array.isArray(v) ? (v as T[]).filter((x) => typeof (x as { title?: unknown } | null)?.title === "string") : [];
  } catch {
    return [];
  }
}

/** Emptied, not removed: a missing list would be filled again from the old dated ones (migrateGuestPlanList). */
const clearList = (key: string) => localStorage.setItem(`rp_${key}`, "[]");

const hasContent = (r: DayRecord) =>
  Object.values(r.prayers).includes(true) || anyText(r.quran) || r.amal.length > 0 || anyText(r.journal);

/** The dated records an account has a place for: Ramadan days, and today (day 1 outside Ramadan, as on the trackers). */
function guestDays(months: RamadanMonth[], todayISO: string): { dateISO: string; day: number; record: DayRecord }[] {
  const dates = new Set(Object.keys(localStorage).flatMap((k) => DAY_KEY.exec(k)?.[1] ?? []));
  return [...dates].sort().flatMap((dateISO) => {
    const day = logDayOfDate(months, dateISO, todayISO);
    const record = readGuestDay(dateISO);
    return day !== null && hasContent(record) ? [{ dateISO, day, record }] : [];
  });
}

/** The khatam's marks stay on the device; only the days are added. */
const khatamDates = (months: RamadanMonth[], todayISO: string) =>
  unclaimedKhatamDates().filter((dateISO) => logDayOfDate(months, dateISO, todayISO) !== null);

export function hasGuestRecords(months: RamadanMonth[], todayISO: string): boolean {
  try {
    return (
      storedList(GUEST_PLAN_TASKS_KEY).length > 0 ||
      storedList(GUEST_PLAN_GOALS_KEY).length > 0 ||
      readGuestReminderRules().length > 0 ||
      guestDays(months, todayISO).length > 0 ||
      khatamDates(months, todayISO).length > 0
    );
  } catch {
    return false; // storage blocked: nothing kept either
  }
}

/** Both texts, the account's first. Null when they do not fit in one entry. */
function joined(account: string, device: string): string | null {
  if (!device.trim() || account.includes(device)) return account;
  const both = account.trim() ? `${account}\n\n${device}` : device;
  return both.length <= JOURNAL_MAX ? both : null;
}

async function importDay({ dateISO, day, record }: ReturnType<typeof guestDays>[number]): Promise<boolean> {
  const log = await getDailyLogAction(day, dateISO);
  if (!log.ok) return false;
  const { prayers, quran, checklist, journal } = log.data ?? { ...EMPTY_DAY, checklist: [] };
  const ticked = Object.entries(record.prayers).filter(([, done]) => done === true);
  const amal = [...new Set([...checklist, ...record.amal])];
  const reflection = joined(journal.reflection, record.journal.reflection);
  const myDua = joined(journal.myDua, record.journal.myDua);
  // Only what is sent here may leave the device below.
  const parts = {
    ...(ticked.length > 0 ? { prayers: { ...prayers, ...Object.fromEntries(ticked) } } : {}),
    ...(anyText(record.quran) && !anyText(quran) ? { quran: record.quran } : {}),
    ...(record.amal.length > 0 && amal.length <= CHECKLIST_MAX_ITEMS ? { checklist: amal } : {}),
    ...(anyText(record.journal) && reflection !== null && myDua !== null ? { journal: { reflection, myDua } } : {}),
  };
  if (Object.keys(parts).length > 0) {
    const res = await saveDailyLogAction({ day, logDate: dateISO, ...parts });
    if (!res.ok) return false;
  }
  if (parts.prayers) localStorage.removeItem(`rp_salah_${dateISO}`);
  if (parts.quran) localStorage.removeItem(`rp_quran_${dateISO}`);
  if (parts.checklist) localStorage.removeItem(`rp_amal_${dateISO}`);
  if (parts.journal) localStorage.removeItem(`rp_journal_${dateISO}`);
  // Another reading place already in the account is not a failure: the account's stays, the device keeps its own.
  return (record.amal.length === 0 || !!parts.checklist) && (!anyText(record.journal) || !!parts.journal);
}

/** The note about an item (time window, day ticked) is kept on the device by item id: it follows to the new id. */
function moveNote(from: string, to: string) {
  try {
    const notes = JSON.parse(localStorage.getItem(PLAN_ITEM_META_KEY) ?? "{}") as ItemNotes;
    if (!notes[from]) return;
    const doneOn = [notes[from].doneOn, notes[to]?.doneOn].filter(Boolean).sort().at(-1); // the newer tick counts
    const note = { ...notes[from], ...notes[to], ...(doneOn ? { doneOn } : {}) };
    localStorage.setItem(PLAN_ITEM_META_KEY, JSON.stringify({ ...notes, [to]: note }));
  } catch {
    // The item falls back to the window guessed from its title.
  }
}

async function importTasks(): Promise<boolean> {
  const mine = storedList<PlanTaskDTO>(GUEST_PLAN_TASKS_KEY);
  if (mine.length === 0) return true;
  const theirs = await listPlanTasksAction();
  if (!theirs.ok) return false;
  for (const item of mine) {
    const title = item.title.trim().slice(0, 180);
    if (!title) continue;
    let kept = theirs.data.find((x) => titleKey(x.title) === titleKey(title));
    if (!kept) {
      const res = await createPlanTaskAction({ title });
      if (!res.ok) return false;
      kept = res.data;
    }
    moveNote(item.id, kept.id);
    // The newer tick counts.
    if (item.isDone && item.dueDate && !(kept.dueDate && kept.dueDate >= item.dueDate)) {
      const res = await updatePlanTaskAction({ id: kept.id, title: kept.title, isDone: true, dueDate: item.dueDate });
      if (!res.ok) return false;
    }
  }
  clearList(GUEST_PLAN_TASKS_KEY);
  return true;
}

async function importGoals(): Promise<boolean> {
  const mine = storedList<PrayerGoalDTO>(GUEST_PLAN_GOALS_KEY);
  if (mine.length === 0) return true;
  const theirs = await listPrayerGoalsAction();
  if (!theirs.ok) return false;
  for (const item of mine) {
    const title = item.title.trim().slice(0, 140);
    if (!title) continue;
    let kept = theirs.data.find((x) => titleKey(x.title) === titleKey(title));
    if (!kept) {
      const res = await createPrayerGoalAction({ title, targetCount: item.targetCount, targetUnit: item.targetUnit });
      if (!res.ok) return false;
      kept = res.data;
    }
    moveNote(item.id, kept.id);
    if (item.isCompleted && !kept.isCompleted) {
      const res = await updatePrayerGoalAction({ ...kept, isCompleted: true });
      if (!res.ok) return false;
    }
  }
  clearList(GUEST_PLAN_GOALS_KEY);
  return true;
}

async function importReminders(): Promise<boolean> {
  const mine = readGuestReminderRules();
  if (mine.length === 0) return true;
  const theirs = await listReminderRulesAction();
  if (!theirs.ok) return false;
  for (const { id, type, label, offsetMinutes, channels, enabled } of mine) {
    const same = theirs.data.find((x) => x.type === type && x.offsetMinutes === offsetMinutes && x.label === label);
    if (same) {
      movePausedReminder(id, same.id);
      continue;
    }
    const res = await createReminderRuleAction({ type, label, offsetMinutes, channels, enabled });
    if (!res.ok) return false;
    movePausedReminder(id, res.data.id);
  }
  clearList(GUEST_REMINDER_RULES_KEY);
  return true;
}

let last: Promise<unknown> = Promise.resolve();

/**
 * True when everything was added. One run at a time, across tabs too where the browser has locks: a second run then
 * finds the device already emptied instead of adding everything twice.
 */
export function importGuestRecords(months: RamadanMonth[], todayISO: string): Promise<boolean> {
  const run = () => importAll(months, todayISO);
  const result = last.then(async (): Promise<boolean> => (navigator.locks ? navigator.locks.request("rp-guest-import", run) : run()));
  last = result.catch(() => {});
  return result;
}

/** One part failing does not stop the others. */
async function importAll(months: RamadanMonth[], todayISO: string): Promise<boolean> {
  let all = true;
  for (const day of guestDays(months, todayISO)) all = (await importDay(day)) && all;
  khatamDates(months, todayISO).forEach(claimKhatamDay);
  all = (await syncKhatamLog(months, todayISO)) && all;
  for (const part of [importTasks, importGoals, importReminders]) all = (await part()) && all;
  return all;
}
