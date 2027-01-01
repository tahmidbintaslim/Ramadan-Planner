import { useMemo, useSyncExternalStore } from "react";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { subscribeStoredLocation } from "@/lib/user-location";
import { planTimetableUrl, useCached } from "@/lib/data-cache";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { KHATAM_EVENT, KHATAM_KEY, khatamPlan, parseKhatam } from "@/lib/khatam";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, pausedDates } from "@/lib/pause";
import { quranNoted, quranRun } from "@/components/progress/progress-logic";

// Data the plan screen reads from elsewhere in the app: the Ramadan timetable (night times and odd-night rows),
// and the khatam's progress (para and streak, from localStorage).

/** The Ramadan timetable for the stored location, else the device time zone (shared data cache; same API as the timetable screen). */
export function usePlanTimetable(enabled: boolean): { timetable: RamadanTimetable | null; failed: boolean } {
  const url = useSyncExternalStore(subscribeStoredLocation, () => (enabled ? planTimetableUrl() : null), () => null);
  const { data, error } = useCached<RamadanTimetable>(url);
  return { timetable: data ?? null, failed: error };
}

// ── Quran progress ──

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

/** The dates with a Quran entry, as one string (changes when any of them does). */
function readQuranSnapshot(): string {
  try {
    // A juz finished in the khatam plan is Quran that day too.
    const days: string[] = Object.values(parseKhatam(localStorage.getItem(KHATAM_KEY)));
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      const m = key ? DAY_KEY.exec(key) : null;
      if (m && hasQuranEntry(localStorage.getItem(key!))) days.push(m[1]);
    }
    return days.sort().join(",");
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
 * The khatam plan's finished juz (`para`) and first unfinished one (`next`), and the day streak; null/1/0 until known (and
 * on the server). `logged` adds the dates with Quran in a signed-in user's daily logs, which are not on the device.
 */
export function useQuranProgress(logged?: ReadonlySet<string>): { para: number | null; next: number; streak: number } {
  const snapshot = useSyncExternalStore(subscribeStorage, readQuranSnapshot, () => "");
  const todayISO = useLocalTodayISO();
  const pauseRaw = useStoredRaw(PAUSE_KEY, PAUSE_EVENT);
  const khatamRaw = useStoredRaw(KHATAM_KEY, KHATAM_EVENT);
  return useMemo(() => {
    const dates = new Set([...(snapshot ? snapshot.split(",") : []), ...(logged ?? [])]);
    const khatam = khatamPlan(parseKhatam(khatamRaw), null, todayISO);
    return { para: khatam.done || null, next: khatam.next ?? 30, streak: quranRun(dates, pausedDates(parsePause(pauseRaw), todayISO), todayISO) };
  }, [snapshot, todayISO, logged, pauseRaw, khatamRaw]);
}
