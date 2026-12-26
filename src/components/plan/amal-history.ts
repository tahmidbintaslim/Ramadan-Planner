import { noteAmalAction } from "@/actions/planner";
import { readGuestDay, withAmal, writeGuestDay } from "@/lib/day-records";

// The plan's lists remember only the last tick of each item. Each tick is also noted under its day (guests: rp_amal_<date>;
// signed in: the daily log's checklist), so "My Ramadan" can show what was done on earlier days.

// One write at a time: each one reads the day's list first, so two quick ticks must not overtake each other.
let queue: Promise<unknown> = Promise.resolve();

/** Resolves once every noted tick is saved (or has failed), so a screen can load the days after them. */
export const amalHistorySettled = (): Promise<unknown> => queue;

/** Notes that `title` was ticked or unticked for a day; `clerkId` is null for a guest. `day` is the date's roza; signed-in days outside Ramadan are not kept. */
export function noteAmal(tick: { clerkId: string | null; title: string; dateISO: string; day: number | null; done: boolean }): void {
  const { clerkId, title, dateISO, day, done } = tick;
  if (clerkId === null) {
    writeGuestDay(dateISO, { amal: withAmal(readGuestDay(dateISO).amal, title, done) });
    return;
  }
  if (day === null || day < 1 || day > 30) return;
  // A failed note is dropped: the tick itself is saved with the plan, only its place in the history is missing.
  queue = queue.then(() => noteAmalAction({ clerkId, day, logDate: dateISO, title, done })).catch(() => {});
}
