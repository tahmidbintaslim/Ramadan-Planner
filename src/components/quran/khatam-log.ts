// The khatam's marks stay on the device. For a signed-in user the highest juz finished on each date is also noted in
// that day's log, so it counts as a Quran day on their other devices and in My Ramadan.
import { getDailyLogAction, saveDailyLogAction } from "@/actions/planner";
import { paraFromText } from "@/components/plan/plan-logic";
import { KHATAM_KEY, KHATAM_LOGGED_KEY, parseKhatam } from "@/lib/khatam";
import { logDayOfDate, type RamadanMonth } from "@/lib/ramadan-month";

/** Date -> the para this device last noted in the account ("" = none yet). A date in it is the account's to keep. */
function readLogged(): Record<string, string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KHATAM_LOGGED_KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function setLogged(dateISO: string, para: string) {
  try {
    localStorage.setItem(KHATAM_LOGGED_KEY, JSON.stringify({ ...readLogged(), [dateISO]: para }));
  } catch {
    // Storage blocked: the mark did not stick either.
  }
}

/** The date's marks belong to the signed-in account from now on; syncKhatamLog sends them. */
export function claimKhatamDay(dateISO: string) {
  if (!(dateISO in readLogged())) setLogged(dateISO, "");
}

const readKhatam = () => parseKhatam(localStorage.getItem(KHATAM_KEY));

/** Dates with marks made as a guest: they reach an account only when its owner says yes (GuestImportCard). */
export function unclaimedKhatamDates(): string[] {
  const logged = readLogged();
  return [...new Set(Object.values(readKhatam()))].filter((date) => !(date in logged)).sort();
}

/** The highest juz marked on a date, as the log keeps it; "" for none. */
function paraOf(dateISO: string): string {
  const juz = Object.entries(readKhatam()).flatMap(([n, date]) => (date === dateISO ? [Number(n)] : []));
  return juz.length > 0 ? String(Math.max(...juz)) : "";
}

async function syncDate(dateISO: string, day: number): Promise<boolean> {
  const res = await getDailyLogAction(day, dateISO);
  const mine = readLogged()[dateISO];
  if (!res.ok) return false;
  if (mine === undefined) return true; // signed out or a new khatam meanwhile
  const quran = res.data?.quran ?? { para: "", surah: "", ayah: "", pages: "" };
  const para = paraOf(dateISO);
  // A higher para from another device stays; only what this device noted may be lowered or cleared.
  const replaces = Number(para) > (paraFromText(quran.para) ?? 0) || (mine !== "" && quran.para === mine);
  if (replaces && para !== quran.para) {
    const saved = await saveDailyLogAction({ day, logDate: dateISO, quran: { ...quran, para } });
    if (!saved.ok) return false;
  }
  if (dateISO in readLogged()) setLogged(dateISO, para);
  return true;
}

let queue: Promise<unknown> = Promise.resolve();

/** Sends what the account does not have yet; false when something has to wait for the next try. One run at a time. */
export function syncKhatamLog(months: RamadanMonth[], todayISO: string): Promise<boolean> {
  const result = queue.then(async () => {
    let all = true;
    for (const [dateISO, noted] of Object.entries(readLogged())) {
      const day = logDayOfDate(months, dateISO, todayISO);
      if (day !== null && noted !== paraOf(dateISO)) all = (await syncDate(dateISO, day).catch(() => false)) && all;
    }
    return all;
  }).catch(() => false);
  queue = result;
  return result;
}
