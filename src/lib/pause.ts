// Pause mode: prayer tracking off for a while (period, illness, travel) and a count of fasts to make up later.
// Private: it never leaves this device, also for signed-in users, and sign-out removes it (sign-out-cleanup.ts).
import { shiftISO } from "@/lib/local-day";

export const PAUSE_KEY = "rp_pause";
export const PAUSE_EVENT = "rp:pause";
const MAX_FASTS = 999;
/** Paused dates kept: as long as the daily history. */
const MAX_DAYS = 120;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface Pause {
  paused: boolean;
  /** Fasts still to make up. The user sets it; the app never infers it. */
  fasts: number;
  /** The date the running pause began. */
  since?: string;
  /** Dates of finished pauses, so "My Ramadan" shows them as rest days and not as empty ones. */
  days?: string[];
}

/** Storage can be hand-edited or from another version: anything invalid reads as off / 0. */
export function parsePause(raw: string | null): Pause {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Pause> | null;
    const fasts = Number.isInteger(v?.fasts) ? Math.min(MAX_FASTS, Math.max(0, v!.fasts!)) : 0;
    const paused = v?.paused === true;
    const days = Array.isArray(v?.days) ? v.days.filter((d) => typeof d === "string" && ISO_DAY.test(d)).slice(-MAX_DAYS) : [];
    return {
      paused,
      fasts,
      ...(paused && typeof v?.since === "string" && ISO_DAY.test(v.since) ? { since: v.since } : {}),
      ...(days.length > 0 ? { days } : {}),
    };
  } catch {
    return { paused: false, fasts: 0 };
  }
}

/** False when storage is blocked or full: nothing changed. */
export function writePause(next: Pause): boolean {
  try {
    localStorage.setItem(PAUSE_KEY, JSON.stringify(parsePause(JSON.stringify(next))));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(PAUSE_EVENT));
  return true;
}

/** Every paused date up to today (a pause without a start date, from before dates were kept, counts for today only). */
export function pausedDates(pause: Pause, todayISO: string): Set<string> {
  const out = new Set(pause.days);
  if (!pause.paused) return out;
  out.add(todayISO);
  for (let day = todayISO, n = 0; pause.since && day > pause.since && n < MAX_DAYS; n += 1) {
    day = shiftISO(day, -1);
    out.add(day);
  }
  return out;
}

const sorted = (days: Set<string>) => [...days].sort();

/** Starts or ends the pause. The day it ends is an ordinary day again. */
export function togglePause(pause: Pause, todayISO: string): Pause {
  if (!pause.paused) return { ...pause, paused: true, since: todayISO };
  const days = pausedDates(pause, todayISO);
  days.delete(todayISO);
  return { paused: false, fasts: pause.fasts, days: sorted(days) };
}

/** Marks one past date as a rest day, or as an ordinary day. */
export function setPausedDate(pause: Pause, dateISO: string, on: boolean, todayISO: string): Pause {
  const days = pausedDates(pause, todayISO);
  if (on) days.add(dateISO);
  else days.delete(dateISO);
  // A running pause goes on from today; its earlier dates are now in the list.
  if (pause.paused) days.delete(todayISO);
  return { ...pause, days: sorted(days), ...(pause.paused ? { since: todayISO } : {}) };
}
