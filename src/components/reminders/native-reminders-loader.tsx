import { lazy, Suspense } from "react";
import { useNativeNotifications } from "@/lib/native-notifications";

// Only the iPhone app downloads this code. A failed download (offline, a new deploy) must not take the page down.
const nothing = { default: () => null };
const Sync = lazy(() => import("./native-reminders").then((m) => ({ default: m.NativeReminderSync })).catch(() => nothing));
const Card = lazy(() => import("./native-reminders").then((m) => ({ default: m.NativeReminderCard })).catch(() => nothing));

/** In the iPhone app: keeps the phone's scheduled reminders up to date, or (`card`) says whether they work. */
export function NativeReminders({ card = false }: { card?: boolean }) {
  if (!useNativeNotifications()) return null;
  return <Suspense fallback={null}>{card ? <Card /> : <Sync />}</Suspense>;
}
