// What someone kept as a guest, added to their account when they sign in and say yes (GuestImportCard). It uses the
// same server functions as the screens. Each part leaves the device only after the account has it, so a lost connection
// costs nothing and a second try goes on from there. The account wins: only its gaps are filled.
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
import { PLAN_ITEM_META_KEY } from "@/components/plan/plan-item-meta";
import { EMPTY_DAY, readGuestDay, type DayRecord } from "@/lib/day-records";
import { GUEST_PLAN_GOALS_KEY, GUEST_PLAN_TASKS_KEY } from "@/lib/guest-plan";
import { GUEST_REMINDER_RULES_KEY, readGuestReminderRules } from "@/lib/guest-reminders";
import { CHECKLIST_MAX_ITEMS } from "@/lib/planner-limits";
import { rozaOfDate, type RamadanMonth } from "@/lib/ramadan-month";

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

const hasContent = (r: DayRecord) =>
  Object.values(r.prayers).includes(true) || anyText(r.quran) || r.amal.length > 0 || anyText(r.journal);

/** The dated records an account has a place for: Ramadan days, and today (day 1 outside Ramadan, as on the trackers). */
function guestDays(months: RamadanMonth[], todayISO: string): { dateISO: string; day: number; record: DayRecord }[] {
  const dates = new Set(Object.keys(localStorage).flatMap((k) => DAY_KEY.exec(k)?.[1] ?? []));
  return [...dates].sort().flatMap((dateISO) => {
    const day = months.map((m) => rozaOfDate(m, dateISO)).find((d) => d !== null) ?? (dateISO === todayISO ? 1 : null);
    const record = readGuestDay(dateISO);
    return day !== null && hasContent(record) ? [{ dateISO, day, record }] : [];
  });
}

export function hasGuestRecords(months: RamadanMonth[], todayISO: string): boolean {
  try {
    return (
      storedList(GUEST_PLAN_TASKS_KEY).length > 0 ||
      storedList(GUEST_PLAN_GOALS_KEY).length > 0 ||
      readGuestReminderRules().length > 0 ||
      guestDays(months, todayISO).length > 0
    );
  } catch {
    return false; // storage blocked: nothing kept either
  }
}

async function importDay({ dateISO, day, record }: ReturnType<typeof guestDays>[number]): Promise<boolean> {
  const log = await getDailyLogAction(day, dateISO);
  if (!log.ok) return false;
  const { prayers, quran, checklist, journal } = log.data ?? { ...EMPTY_DAY, checklist: [] };
  const ticked = Object.entries(record.prayers).filter(([, done]) => done === true);
  const res = await saveDailyLogAction({
    day,
    logDate: dateISO,
    ...(ticked.length > 0 ? { prayers: { ...prayers, ...Object.fromEntries(ticked) } } : {}),
    ...(anyText(record.quran) && !anyText(quran) ? { quran: record.quran } : {}),
    ...(record.amal.length > 0 ? { checklist: [...new Set([...checklist, ...record.amal])].slice(0, CHECKLIST_MAX_ITEMS) } : {}),
    ...(anyText(record.journal)
      ? { journal: { reflection: journal.reflection || record.journal.reflection, myDua: journal.myDua || record.journal.myDua } }
      : {}),
  });
  if (!res.ok) return false;
  for (const family of ["salah", "quran", "amal", "journal"]) localStorage.removeItem(`rp_${family}_${dateISO}`);
  return true;
}

/** The note about an item (time window, day ticked) is kept on the device by item id: it follows to the new id. */
function moveNote(from: string, to: string) {
  try {
    const notes = JSON.parse(localStorage.getItem(PLAN_ITEM_META_KEY) ?? "{}") as Record<string, unknown>;
    if (notes[from]) localStorage.setItem(PLAN_ITEM_META_KEY, JSON.stringify({ ...notes, [to]: notes[to] ?? notes[from] }));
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
  localStorage.removeItem(`rp_${GUEST_PLAN_TASKS_KEY}`);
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
  localStorage.removeItem(`rp_${GUEST_PLAN_GOALS_KEY}`);
  return true;
}

async function importReminders(): Promise<boolean> {
  const mine = readGuestReminderRules();
  if (mine.length === 0) return true;
  const theirs = await listReminderRulesAction();
  if (!theirs.ok) return false;
  for (const { type, label, offsetMinutes, channels, enabled } of mine) {
    if (theirs.data.some((x) => x.type === type && x.offsetMinutes === offsetMinutes && x.label === label)) continue;
    const res = await createReminderRuleAction({ type, label, offsetMinutes, channels, enabled });
    if (!res.ok) return false;
  }
  localStorage.removeItem(`rp_${GUEST_REMINDER_RULES_KEY}`);
  return true;
}

/** True when everything was added. One part failing does not stop the others. */
export async function importGuestRecords(months: RamadanMonth[], todayISO: string): Promise<boolean> {
  let all = true;
  for (const day of guestDays(months, todayISO)) all = (await importDay(day)) && all;
  for (const part of [importTasks, importGoals, importReminders]) all = (await part()) && all;
  return all;
}
