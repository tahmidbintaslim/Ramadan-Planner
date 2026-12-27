"use client";

import { useEffect, useState, useTransition } from "react";
import { useSearch } from "@tanstack/react-router";
import {
  disconnectGoogleCalendarAction,
  getGoogleCalendarStatusAction,
  getOrCreateIcsLinkAction,
  getPushStatusAction,
  revokeIcsLinkAction,
  syncGoogleCalendarAction,
} from "@/actions/integrations";
import { useAuth } from "@/components/providers/auth-provider";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Input, fieldClass } from "@/components/ui/input";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatDateTime } from "@/lib/clock-format";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { useNativeNotifications } from "@/lib/native-notifications";
import { subscribeToPush } from "@/lib/push-subscribe";
import { StatusNote } from "./settings-ui";

/** Settings › Calendar and notifications: Google Calendar, the private calendar link and push on this device. */
export function ConnectionsScreen() {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const locale = useLocale();
  const [clockFormat] = useClockFormat();
  // Only the `google` result param is read (set by the Google OAuth callback redirect).
  const search = useSearch({ strict: false }) as { google?: unknown };
  const { isGuest, loading } = useAuth();
  const native = useNativeNotifications();
  const [isPending, startTransition] = useTransition();
  // The sign-in note waits for auth, so a signed-in user never sees it while Clerk loads.
  const showSignInNote = !loading && isGuest;

  const [icsLink, setIcsLink] = useState<string>("");
  // A link exists on the server but its URL cannot be shown again (only the secret's hash is stored).
  const [icsActive, setIcsActive] = useState(false);
  const [pushCount, setPushCount] = useState<number>(0);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleSyncedAt, setGoogleSyncedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || isGuest) return;
    startTransition(async () => {
      const [pushRes, googleRes] = await Promise.all([getPushStatusAction(), getGoogleCalendarStatusAction()]);
      if (pushRes.ok) setPushCount(pushRes.data.subscriptions);
      if (googleRes.ok) {
        setGoogleConnected(googleRes.data.connected);
        setGoogleSyncedAt(googleRes.data.syncedAt);
      }
    });
  }, [isGuest, loading]);

  const googleParam = search.google === undefined || search.google === null ? "" : String(search.google);

  const generateIcsLink = () => {
    if (isGuest) return;

    setError(null);
    startTransition(async () => {
      const res = await getOrCreateIcsLinkAction();
      if (!res.ok) {
        setError(t("genericError"));
        return;
      }

      setIcsActive(res.data.active);
      if (res.data.urlPath) {
        setIcsLink(`${window.location.origin}${res.data.urlPath}`);
        setStatus(t("icsReady"));
      } else {
        setIcsLink("");
        setStatus(t("icsActiveHidden"));
      }
    });
  };

  const revokeIcsLink = () => {
    if (isGuest) return;

    setError(null);
    startTransition(async () => {
      const res = await revokeIcsLinkAction();
      if (!res.ok) {
        setError(t("genericError"));
        return;
      }

      setIcsLink("");
      setIcsActive(false);
      setStatus(t("icsRevoked"));
    });
  };

  const syncGoogleCalendar = () => {
    if (isGuest) return;

    setError(null);
    startTransition(async () => {
      const res = await syncGoogleCalendarAction();
      if (!res.ok) {
        setError(
          res.error === "google_not_connected"
            ? t("googleConnectRequired")
            : t("genericError"),
        );
        return;
      }

      setGoogleSyncedAt(new Date().toISOString());
      setGoogleConnected(true);
      setStatus(
        t("googleSynced", {
          count: formatLocalizedNumber(res.data.syncedEvents, locale),
        }),
      );
    });
  };

  const disconnectGoogleCalendar = () => {
    if (isGuest) return;

    setError(null);
    startTransition(async () => {
      const res = await disconnectGoogleCalendarAction();
      if (!res.ok) {
        setError(t("genericError"));
        return;
      }

      setGoogleConnected(false);
      setGoogleSyncedAt(null);
      setStatus(t("googleDisconnected"));
    });
  };

  const enablePush = async () => {
    if (isGuest) return;
    const result = await subscribeToPush();
    if (result !== "ok") {
      setError(
        result === "unsupported"
          ? t("pushUnsupported")
          : result === "missing-key"
            ? t("pushMissingKey")
            : result === "denied"
              ? t("pushPermissionDenied")
              : t("genericError"),
      );
      return;
    }
    const statusRes = await getPushStatusAction();
    if (statusRes.ok) setPushCount(statusRes.data.subscriptions);
    setStatus(t("pushEnabled"));
  };

  const reason = showSignInNote ? "connections-signin-reason" : undefined;

  return (
    <>
      <StatusNote
        error={error ?? (!status && googleParam && googleParam !== "connected" ? t("googleConnectError") : null)}
        status={status ?? (googleParam === "connected" ? t("googleConnected") : null)}
      />
      {showSignInNote ? (
        <p id={reason} className="rp-small rounded-rp-md bg-rp-accent-tint px-4 py-3 text-rp-ink">
          {t("signInRequired")}{" "}
          <Link href="/sign-in" className="py-3 font-semibold text-rp-accent underline-offset-4 hover:underline">
            {tAuth("login")}
          </Link>
        </p>
      ) : null}

      {/* Web push. In the iPhone app the phone schedules the reminders: the Reminders screen turns them on. */}
      {native ? null : (
        <section aria-labelledby="settings-notifications" className="space-y-2">
          <h2 id="settings-notifications" className="rp-caption px-4 text-rp-muted">
            {t("notifications")}
          </h2>
          <div className="space-y-3 rounded-rp-md bg-rp-surface p-4">
            <p className="rp-small text-rp-muted">{t("pushSubscriptions", { count: formatLocalizedNumber(pushCount, locale) })}</p>
            <Button variant="outline" onClick={enablePush} disabled={isGuest} aria-describedby={reason}>
              {t("enablePush")}
            </Button>
          </div>
        </section>
      )}

      <section aria-labelledby="settings-calendar" className="space-y-2">
        <h2 id="settings-calendar" className="rp-caption px-4 text-rp-muted">
          {t("calendarSync")}
        </h2>
        <div className="space-y-3 rounded-rp-md bg-rp-surface p-4">
          <h3 className="rp-headline text-rp-ink">{t("googleCalendar")}</h3>
          <p className="rp-small rp-measure text-rp-muted">{t(googleConnected ? "googleConnectedHint" : "googleDisconnectedHint")}</p>
          {googleSyncedAt ? (
            <p className="rp-caption text-rp-muted">
              {t("googleLastSynced", { at: formatDateTime(new Date(googleSyncedAt), locale, clockFormat) })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {googleConnected ? (
              <>
                <Button variant="outline" onClick={syncGoogleCalendar} disabled={isPending || isGuest}>
                  {t("syncGoogle")}
                </Button>
                <Button variant="destructive" onClick={disconnectGoogleCalendar} disabled={isPending || isGuest}>
                  {t("disconnectGoogle")}
                </Button>
              </>
            ) : isGuest ? (
              // A link cannot be disabled, and without an account there is nothing to connect.
              <Button variant="outline" disabled aria-describedby={reason}>
                {t("connectGoogle")}
              </Button>
            ) : (
              <Button variant="outline" asChild>
                <Link href="/api/calendar/google/connect">{t("connectGoogle")}</Link>
              </Button>
            )}
          </div>
        </div>
        <div className="space-y-3 rounded-rp-md bg-rp-surface p-4">
          <p className="rp-small rp-measure text-rp-muted">{t("calendarSyncDesc")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={generateIcsLink} disabled={isPending || isGuest} aria-describedby={reason}>
              {t("generateIcs")}
            </Button>
            {icsLink || icsActive ? (
              <Button variant="destructive" onClick={revokeIcsLink} disabled={isPending || isGuest}>
                {t("revokeIcs")}
              </Button>
            ) : null}
          </div>
          {icsLink ? <Input value={icsLink} readOnly aria-label={t("calendarSync")} onFocus={(e) => e.target.select()} className={fieldClass} /> : null}
        </div>
      </section>
    </>
  );
}
