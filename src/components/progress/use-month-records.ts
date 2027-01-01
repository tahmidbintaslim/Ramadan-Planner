import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { listRamadanLogsAction, saveDailyLogAction, type DailyLogDTO } from "@/actions/planner";
import { useAuth } from "@/components/providers/auth-provider";
import { amalHistorySettled } from "@/components/plan/amal-history";
import { DAY_RECORDS_EVENT, EMPTY_DAY, readGuestDay, writeGuestDay, type DayRecord } from "@/lib/day-records";
import { shiftISO } from "@/lib/local-day";
import { dateOfRoza, midMonthISO, type RamadanMonth } from "@/lib/ramadan-month";
import { useRamadanSeason } from "@/hooks/use-shell-day";
import { useQuranProgress } from "@/components/plan/use-plan-context";
import { quranNoted } from "./progress-logic";
import { signedInFromCookie } from "@/lib/user-location";

function subscribeDevice(onChange: () => void) {
  window.addEventListener(DAY_RECORDS_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(DAY_RECORDS_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const recordOf = (log: DailyLogDTO): DayRecord => ({
  prayers: log.prayers,
  quran: log.quran,
  amal: log.checklist,
  journal: log.journal,
});

/** The month's records, one per roza (index 0 = roza 1). */
const monthOf = (month: RamadanMonth, record: (day: number) => DayRecord | undefined): DayRecord[] =>
  Array.from({ length: month.days }, (_, i) => record(i + 1) ?? EMPTY_DAY);

export interface MonthRecords {
  /** Null until known. */
  records: DayRecord[] | null;
  isGuest: boolean;
  /** Loading failed (signed in only). */
  failed: boolean;
  retry: () => void;
  /** Saves parts of one day; resolves false (and puts the old values back) when they were not kept. */
  save: (day: number, patch: Partial<DayRecord>) => Promise<boolean>;
  /** Shows a change that was saved elsewhere (signed in; a guest's device records show it by themselves). */
  note: (day: number, patch: Partial<DayRecord>) => void;
}

/** The day records of one Ramadan: a guest's from the device, a signed-in user's from their daily logs. */
export function useMonthRecords(month: RamadanMonth | null): MonthRecords {
  const { isGuest: noSession, loading } = useAuth();
  const { startISO, days } = month ?? {};

  // As in usePlanItems: while the auth client loads, a browser without a session cookie is a guest's.
  const guest = useSyncExternalStore(
    subscribeDevice,
    () => noSession && !(loading && signedInFromCookie(document.cookie)),
    () => false,
  );

  // The store's snapshot is a string, so an unrelated write does not re-render the page.
  const device = useSyncExternalStore(
    subscribeDevice,
    () => (guest && month ? JSON.stringify(monthOf(month, (day) => readGuestDay(dateOfRoza(month, day)))) : null),
    () => null,
  );
  const guestRecords = useMemo(() => (device ? (JSON.parse(device) as DayRecord[]) : null), [device]);

  const [loaded, setLoaded] = useState<{ startISO: string; logs: Record<string, DayRecord> } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const signedIn = !loading && !noSession;
  useEffect(() => {
    if (!signedIn || !startISO || !days) return;
    let live = true;
    void amalHistorySettled()
      .then(() => listRamadanLogsAction(midMonthISO({ startISO, days, year: 0 })))
      .then((res) => {
        if (!live) return;
        setFailed(!res.ok);
        if (res.ok) setLoaded({ startISO, logs: Object.fromEntries(res.data.map((log) => [log.date, recordOf(log)])) });
      });
    return () => {
      live = false;
    };
  }, [signedIn, startISO, days, attempt]);
  const logs = signedIn && loaded?.startISO === startISO ? loaded?.logs : undefined;
  const serverRecords = useMemo(
    () => (logs && startISO && days ? monthOf({ startISO, days, year: 0 }, (day) => logs[shiftISO(startISO, day - 1)]) : null),
    [logs, startISO, days],
  );

  const note = useCallback((day: number, patch: Partial<DayRecord>) => {
    setLoaded((prev) => {
      if (!prev) return prev;
      const dateISO = shiftISO(prev.startISO, day - 1);
      return { ...prev, logs: { ...prev.logs, [dateISO]: { ...(prev.logs[dateISO] ?? EMPTY_DAY), ...patch } } };
    });
  }, []);

  const save = useCallback(
    async (day: number, patch: Partial<DayRecord>): Promise<boolean> => {
      if (!month) return false;
      const dateISO = dateOfRoza(month, day);
      if (guest) return writeGuestDay(dateISO, patch);
      const before = logs?.[dateISO] ?? EMPTY_DAY;
      note(day, patch);
      const { amal, ...rest } = patch;
      const res = await saveDailyLogAction({ day, logDate: dateISO, ...rest, ...(amal ? { checklist: amal } : {}) });
      // Only the parts this save touched go back: another part may have been saved meanwhile.
      if (!res.ok) note(day, Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof DayRecord]])));
      return res.ok;
    },
    [month, guest, logs, note],
  );

  return {
    records: guest ? guestRecords : serverRecords,
    isGuest: guest,
    failed: failed && !serverRecords,
    retry: () => setAttempt((n) => n + 1),
    save,
    note,
  };
}

/** Dates with Quran in the daily log. */
export const quranDatesOf = (month: RamadanMonth, records: readonly DayRecord[]): Set<string> =>
  new Set(records.flatMap((r, i) => (quranNoted(r.quran) ? [dateOfRoza(month, i + 1)] : [])));

/** The Quran streak for /plan: a guest's is on the device, a signed-in user's comes from this Ramadan's daily logs. */
export function useQuranStreak(): number {
  const { isGuest } = useAuth();
  const season = useRamadanSeason();
  const month = !isGuest && season?.phase === "during" ? season.month : null;
  const { records } = useMonthRecords(month);
  const logged = useMemo(() => (month && records ? quranDatesOf(month, records) : undefined), [month, records]);
  return useQuranProgress(logged).streak;
}
