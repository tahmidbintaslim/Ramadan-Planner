// The fasts someone has marked as kept, by date. Private like pause mode (pause.ts): only on this device, also for
// signed-in users, and sign-out removes it. Only the person marks a fast; the app never infers one.

export const FASTS_KEY = "rp_fasts";
export const FASTS_EVENT = "rp:fasts";
/** Two Ramadans and some more. */
const MAX_DATES = 90;

/** Valid dates only, oldest first: storage can be hand-edited or from another version. */
export function parseFasts(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    const dates = v.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
    return [...new Set(dates)].sort().slice(-MAX_DATES);
  } catch {
    return [];
  }
}

export function setFast(dateISO: string, kept: boolean): void {
  try {
    const others = parseFasts(localStorage.getItem(FASTS_KEY)).filter((d) => d !== dateISO);
    localStorage.setItem(FASTS_KEY, JSON.stringify(parseFasts(JSON.stringify(kept ? [...others, dateISO] : others))));
  } catch {
    return; // storage blocked or full: the mark does not stick
  }
  window.dispatchEvent(new Event(FASTS_EVENT));
}
