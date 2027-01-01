import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, togglePause, writePause } from "@/lib/pause";
import { pausedRemindersStatus, subscribePausedReminders, syncPausedReminders } from "@/lib/pause-reminders";

/** The pause and its switch: prayer tracking on this device, and the prayer reminders with it. */
export function usePause() {
  const raw = useStoredRaw(PAUSE_KEY, PAUSE_EVENT);
  const pause = useMemo(() => parsePause(raw), [raw]);
  const { isGuest, loading } = useAuth();
  const todayISO = useLocalTodayISO();
  const status = useSyncExternalStore(subscribePausedReminders, () => (loading ? "busy" : pausedRemindersStatus(isGuest)), () => "busy" as const);

  const toggle = () => {
    // Storage blocked: no pause was kept, so no reminder is touched.
    if (writePause(togglePause(pause, todayISO))) void syncPausedReminders(isGuest);
  };
  return { pause, toggle, busy: status === "busy", remindersFailed: status === "failed" };
}

/** In the app shell: finishes a pause or a resume that was cut off, when the app opens and when it is online again. */
export function usePausedRemindersSync(): void {
  const { isGuest, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    const retry = () => {
      if (pausedRemindersStatus(isGuest) === "failed") void syncPausedReminders(isGuest);
    };
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [isGuest, loading]);
}
