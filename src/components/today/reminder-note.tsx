import { useAuth } from "@/components/providers/auth-provider";
import { REMINDERS_HREF } from "@/components/prayer/prayer-list";
import { useNotificationPermission } from "@/components/reminders/use-guest-local-reminders";
import { Link } from "@/components/shared/link";
import { useNativeNotifications } from "@/lib/native-notifications";
import { useTranslations } from "@/i18n/use-intl";

/** Under the prayers when a bell is on: what the reminder still needs, or (guests in a browser) that the app has to be open. */
export function ReminderNote() {
  const t = useTranslations("reminders");
  const { isGuest } = useAuth();
  const native = useNativeNotifications();
  const permission = useNotificationPermission();
  const allowed = permission === "granted";
  // In the iPhone app "unsupported" is only the moment before the permission is known.
  if (native ? allowed || permission === "unsupported" : allowed && !isGuest) return null;
  return (
    <Link href={REMINDERS_HREF} data-testid="reminder-note" className="rp-caption rp-measure flex min-h-11 items-center text-rp-accent">
      {allowed ? t("guestNotifyBody") : `${t("pushOffTitle")} · ${t("pushOffBody")}`}
    </Link>
  );
}
