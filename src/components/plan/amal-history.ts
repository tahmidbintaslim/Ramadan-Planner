import { getDailyLogAction, saveDailyLogAction } from "@/actions/planner";
import { CHECKLIST_MAX_ITEMS } from "@/lib/planner-limits";
import { readGuestDay, withAmal, writeGuestDay } from "@/lib/day-records";

// The plan's lists remember only the last tick of each item. Each tick is also noted under its day (guests: rp_amal_<date>;
// signed in: the daily log's checklist), so "My Ramadan" can show what was done on earlier days.

// One write at a time: each one reads the day's list first, so two quick ticks must not overtake each other.
// shortcut: two devices ticking in the same second can lose one entry, add an atomic append on the server if it matters.
let queue: Promise<unknown> = Promise.resolve();

/** Resolves once every noted tick is saved (or has failed), so a screen can load the days after them. */
export const amalHistorySettled = (): Promise<unknown> => queue;

/** Notes that `title` was ticked or unticked for a day. `day` is the date's roza; signed-in days outside Ramadan are not kept. */
export function noteAmal(tick: { guest: boolean; title: string; dateISO: string; day: number | null; done: boolean }): void {
  const { guest, title, dateISO, day, done } = tick;
  if (guest) {
    writeGuestDay(dateISO, { amal: withAmal(readGuestDay(dateISO).amal, title, done) });
    return;
  }
  if (day === null || day < 1 || day > 30) return;
  queue = queue
    .then(async () => {
      const log = await getDailyLogAction(day, dateISO);
      if (!log.ok) return;
      const checklist = withAmal(log.data?.checklist ?? [], title, done).slice(-CHECKLIST_MAX_ITEMS);
      await saveDailyLogAction({ day, logDate: dateISO, checklist });
    })
    .catch(() => {
      // The tick itself is saved with the plan; only its place in the history is missing.
    });
}
