// Which of the 30 juz (para) the reader has finished, and when, kept on this device only (localStorage) like the
// Quran bookmarks. The daily target is worked out from what is left, so a missed day spreads over the days ahead.

export const KHATAM_KEY = "rp_quran_khatam";
/** What of it is in the account (src/components/quran/khatam-log.ts). */
export const KHATAM_LOGGED_KEY = "rp_quran_khatam_logged";
export const KHATAM_EVENT = "rp:quran-khatam";
const JUZ_COUNT = 30;
/** The month may have 29 days, so the plan finishes by the 29th. */
export const KHATAM_LAST_DAY = 29;

/** Finished juz number -> the local date (YYYY-MM-DD) it was marked on. */
export type Khatam = Record<number, string>;

/** Valid entries only: storage can be hand-edited or from another version. */
export function parseKhatam(raw: string | null): Khatam {
  try {
    const value: unknown = JSON.parse(raw ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(([juz, date]) => /^([1-9]|[12]\d|30)$/.test(juz) && typeof date === "string"),
    );
  } catch {
    return {};
  }
}

function write(next: Khatam): void {
  try {
    localStorage.setItem(KHATAM_KEY, JSON.stringify(next));
  } catch {
    return; // storage blocked or full: the mark does not stick
  }
  window.dispatchEvent(new Event(KHATAM_EVENT));
}

/** Marks a juz finished today, or clears its mark. Returns the date that changed. */
export function toggleJuz(juz: number, todayISO: string): string {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KHATAM_KEY);
  } catch {
    // storage blocked: write() below does nothing either
  }
  const { [juz]: marked, ...rest } = parseKhatam(raw);
  write(marked ? rest : { ...rest, [juz]: todayISO });
  return marked ?? todayISO;
}

/** A new khatam. The days already noted in the account stay there. */
export function resetKhatam(): void {
  try {
    localStorage.removeItem(KHATAM_LOGGED_KEY);
  } catch {
    // storage blocked: nothing kept
  }
  write({});
}

export interface KhatamPlan {
  done: number;
  /** The first unfinished juz, or null once all 30 are done. */
  next: number | null;
  /** Juz still to read today to finish on time (0 = today's share is done), or null outside Ramadan. */
  today: number | null;
}

export function khatamPlan(khatam: Khatam, ramadanDay: number | null, todayISO: string): KhatamPlan {
  const done = Object.keys(khatam).length;
  const next = Array.from({ length: JUZ_COUNT }, (_, i) => i + 1).find((juz) => !khatam[juz]) ?? null;
  if (ramadanDay === null) return { done, next, today: null };
  const doneToday = Object.values(khatam).filter((date) => date === todayISO).length;
  const daysLeft = Math.max(1, KHATAM_LAST_DAY - ramadanDay + 1);
  // Today's share is set by what was left this morning, so finishing it does not raise the bar.
  const share = Math.ceil((JUZ_COUNT - done + doneToday) / daysLeft);
  return { done, next, today: Math.min(JUZ_COUNT - done, Math.max(0, share - doneToday)) };
}
