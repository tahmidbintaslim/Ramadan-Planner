import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useAuth } from "@/components/providers/auth-provider";
import { REMINDERS_HREF } from "@/components/prayer/prayer-list";
import { useNotificationPermission } from "@/components/reminders/use-guest-local-reminders";
import { PERMISSION_EVENT, hasNativeReminders } from "@/lib/native-reminders";
import { Link } from "@/components/shared/link";
import { useTranslations } from "@/i18n/use-intl";
import { hasPushSubscription } from "@/lib/push-subscribe";

/** Under the prayers when a bell is on and this device cannot show it yet. */
export function ReminderNote() {
  const t = useTranslations("reminders");
  const { isGuest } = useAuth();
  const allowed = useNotificationPermission() === "granted";
  // Signed in, reminders come by push: true until checked, so the note does not flash.
  const [subscribed, setSubscribed] = useState(true);
  useEffect(() => {
    if (isGuest) return;
    let live = true;
    const check = () => void hasPushSubscription().then((on) => live && setSubscribed(on));
    check();
    window.addEventListener(PERMISSION_EVENT, check);
    return () => {
      live = false;
      window.removeEventListener(PERMISSION_EVENT, check);
    };
  }, [isGuest]);
  // A guest's reminders need the app open: the Reminders page says so. `allowed` is false while hydrating, so the app
  // check cannot differ from the server render.
  if (allowed && (isGuest || hasNativeReminders() || subscribed)) return null;
  return (
    <Link href={REMINDERS_HREF} data-testid="reminder-note" className="rp-caption rp-measure flex min-h-11 items-center text-rp-accent">
      {t("pushOffShort")}
      <ChevronRight size={16} strokeWidth={LUCIDE_STROKE} aria-hidden />
    </Link>
  );
}
