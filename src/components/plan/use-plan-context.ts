import { useMemo, useSyncExternalStore } from "react";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { subscribeStoredLocation } from "@/lib/user-location";
import { planTimetableUrl, useCached } from "@/lib/data-cache";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { KHATAM_EVENT, KHATAM_KEY, parseKhatam } from "@/lib/khatam";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, pausedDates } from "@/lib/pause";
import { quranNoted, quranRun } from "@/components/progress/progress-logic";
import { paraFromText } from "./plan-logic";

// Data the plan screen reads from elsewhere in the app: the Ramadan timetable (night times and odd-night rows),
// and the Quran tracker's progress (para and streak, from its localStorage entries).

/** The Ramadan timetable for the stored location, else the device time zone (shared data cache; same API as the timetable screen). */
export function usePlanTimetable(enabled: boolean): { timetable: RamadanTimetable | null; failed: boolean } {
  const url = useSyncExternalStore(subscribeStoredLocation, () => (enabled ? planTimetableUrl() : null), () => null);
  const { data, error } = useCached<RamadanTimetable>(url);
  return { timetable: data ?? null, failed: error };
}

// ── Quran tracker progress ──

const QURAN_LAST_READ_KEY = "rp_quran_last_read_v1";
// The tracker's per-day entries: rp_quran_<YYYY-MM-DD> (the local date, see local-day.ts), kept as long as the guest history.
const DAY_KEY = /^rp_quran_(\d{4}-\d{2}-\d{2})$/;

function hasQuranEntry(raw: string | null): boolean {
  if (!raw) return false;
  try {
    return quranNoted((JSON.parse(raw) as Record<string, string> | null) ?? {});
  } catch {
    return false;
  }
}

/** A snapshot string of the Quran entries (changes when any of them does). */
function readQuranSnapshot(): string {
  try {
    const parts: string[] = [localStorage.getItem(QURAN_LAST_READ_KEY) ?? ""];
    // A juz finished in the khatam plan is Quran that day too.
    const days: string[] = Object.values(parseKhatam(localStorage.getItem(KHATAM_KEY)));
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      const m = key ? DAY_KEY.exec(key) : null;
      if (m && hasQuranEntry(localStorage.getItem(key!))) days.push(m[1]);
    }
    parts.push(days.sort().join(","));
    return parts.join("\n");
  } catch {
    return "";
  }
}

function subscribeStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("rp-tracker-updated", onChange);
  window.addEventListener(KHATAM_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("rp-tracker-updated", onChange);
    window.removeEventListener(KHATAM_EVENT, onChange);
  };
}

/**
 * Para (1-30) of the last Quran reading and the day streak; null/0 until known (and on the server). `logged` adds the
 * dates with Quran in a signed-in user's daily logs, which are not on the device.
 */
export function useQuranProgress(logged?: ReadonlySet<string>): { para: number | null; streak: number } {
  const snapshot = useSyncExternalStore(subscribeStorage, readQuranSnapshot, () => "");
  const todayISO = useLocalTodayISO();
  const pauseRaw = useStoredRaw(PAUSE_KEY, PAUSE_EVENT);
  return useMemo(() => {
    const [lastRaw, daysRaw = ""] = snapshot.split("\n");
    let para: number | null = null;
    try {
      para = lastRaw ? paraFromText((JSON.parse(lastRaw) as { para?: unknown }).para) : null;
    } catch {
      para = null;
    }
    const dates = new Set([...(daysRaw ? daysRaw.split(",") : []), ...(logged ?? [])]);
    return { para, streak: quranRun(dates, pausedDates(parsePause(pauseRaw), todayISO), todayISO) };
  }, [snapshot, todayISO, logged, pauseRaw]);
}
