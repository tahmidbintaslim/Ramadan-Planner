import { useMemo, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, togglePause, writePause } from "@/lib/pause";
import { setRemindersPaused } from "@/lib/pause-reminders";

/** The pause and its switch: prayer tracking on this device, and the prayer reminders with it. */
export function usePause() {
  const raw = useStoredRaw(PAUSE_KEY, PAUSE_EVENT);
  const pause = useMemo(() => parsePause(raw), [raw]);
  const { isGuest, loading } = useAuth();
  const todayISO = useLocalTodayISO();
  const [busy, setBusy] = useState(false);
  /** The pause itself changed, but not every reminder could be saved. */
  const [remindersFailed, setRemindersFailed] = useState(false);

  const toggle = async () => {
    setBusy(true);
    writePause(togglePause(pause, todayISO));
    setRemindersFailed(!(await setRemindersPaused(!pause.paused, isGuest)));
    setBusy(false);
  };
  return { pause, toggle, busy: busy || loading, remindersFailed };
}
