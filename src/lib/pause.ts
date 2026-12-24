// Pause mode: prayer tracking off for a while (period, illness, travel) and a count of fasts to make up later.
// Private: it never leaves this device, also for signed-in users, and sign-out removes it (sign-out-cleanup.ts).

export const PAUSE_KEY = "rp_pause";
export const PAUSE_EVENT = "rp:pause";
const MAX_FASTS = 999;

export interface Pause {
  paused: boolean;
  /** Fasts still to make up. The user sets it; the app never infers it. */
  fasts: number;
}

/** Storage can be hand-edited or from another version: anything invalid reads as off / 0. */
export function parsePause(raw: string | null): Pause {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Pause> | null;
    const fasts = Number.isInteger(v?.fasts) ? Math.min(MAX_FASTS, Math.max(0, v!.fasts!)) : 0;
    return { paused: v?.paused === true, fasts };
  } catch {
    return { paused: false, fasts: 0 };
  }
}

export function writePause(next: Pause): void {
  try {
    localStorage.setItem(PAUSE_KEY, JSON.stringify(parsePause(JSON.stringify(next))));
  } catch {
    return; // storage blocked or full: nothing changes
  }
  window.dispatchEvent(new Event(PAUSE_EVENT));
}
