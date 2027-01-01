"use client";

import { useEffect, useId, useState, useTransition, type ReactNode } from "react";
import { useSearch } from "@tanstack/react-router";
import { CalendarClock, ChevronRight } from "lucide-react";
import {
  disconnectGoogleCalendarAction,
  getGoogleCalendarStatusAction,
  getOrCreateIcsLinkAction,
  revokeIcsLinkAction,
  syncGoogleCalendarAction,
} from "@/actions/integrations";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useAuth } from "@/components/providers/auth-provider";
import { DIVIDER, ROW } from "@/components/settings/row";
import { StatusNote } from "@/components/settings/settings-ui";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Input, fieldClass } from "@/components/ui/input";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatDateTime } from "@/lib/clock-format";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { cn } from "@/lib/utils";

/** One way to see the reminders in a calendar: icon, name and hint, and its buttons at the end (below on a narrow row). */
function CalendarRow({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cn(DIVIDER, "flex flex-wrap items-center gap-3 px-4 py-3")}>
      <CalendarClock size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
      <div className="min-w-0 flex-[1_1_9rem]">
        <p id={id} className="rp-row text-rp-ink">{title}</p>
        <p className="rp-small text-rp-muted">{hint}</p>
      </div>
      {children}
    </div>
  );
}

/** The calendar part of Reminders (Figma page 17, 07): Google Calendar and the private calendar link. */
export function CalendarSection() {
  const t = useTranslations("settings");
  const tReminders = useTranslations("reminders");
  const locale = useLocale();
  const [clockFormat] = useClockFormat();
  // Only the `google` result param is read (set by the Google OAuth callback redirect).
  const search = useSearch({ strict: false }) as { google?: unknown };
  const { isGuest, loading } = useAuth();
  const [isPending, startTransition] = useTransition();

  const [icsLink, setIcsLink] = useState<string>("");
  // A link exists on the server but its URL cannot be shown again (only the secret's hash is stored).
  const [icsActive, setIcsActive] = useState(false);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleSyncedAt, setGoogleSyncedAt] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || isGuest) return;
    startTransition(async () => {
      const googleRes = await getGoogleCalendarStatusAction();
      if (googleRes.ok) {
        setGoogleConnected(googleRes.data.connected);
        setGoogleSyncedAt(googleRes.data.syncedAt);
      }
    });
  }, [isGuest, loading]);

  const googleParam = search.google === undefined || search.google === null ? "" : String(search.google);

  const generateIcsLink = () => {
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

  // Until sign-in is known neither version may show: a signed-in user is not a guest.
  if (loading) return null;

  return (
    <section id="calendar" aria-labelledby="reminder-calendar" className="scroll-mt-20 space-y-2" data-testid="reminder-calendar">
      <h2 id="reminder-calendar" className="rp-caption px-4 text-rp-muted">
        {tReminders("calendar")}
      </h2>
      <StatusNote
        error={error ?? (!status && googleParam && googleParam !== "connected" ? t("googleConnectError") : null)}
        status={status ?? (googleParam === "connected" ? t("googleConnected") : null)}
      />
      {isGuest ? (
        <div className="overflow-hidden rounded-rp-md bg-rp-surface">
          <Link href="/sign-in" className={cn(ROW, "min-h-[60px] py-2")}>
            <CalendarClock size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{t("googleDisconnectedHint")}</span>
              <span className="rp-small text-rp-muted">{t("signInRequired")}</span>
            </span>
            <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-rp-md bg-rp-surface">
          <CalendarRow
            title={t("googleCalendar")}
            hint={
              googleSyncedAt
                ? t("googleLastSynced", { at: formatDateTime(new Date(googleSyncedAt), locale, clockFormat) })
                : t(googleConnected ? "googleConnectedHint" : "googleDisconnectedHint")
            }
          >
            {googleConnected ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="soft" size="sm" onClick={syncGoogleCalendar} disabled={isPending}>
                  {t("syncGoogle")}
                </Button>
                <Button variant="quiet" size="sm" onClick={disconnectGoogleCalendar} disabled={isPending}>
                  {t("disconnectGoogle")}
                </Button>
              </div>
            ) : (
              <Button variant="soft" size="sm" asChild>
                <Link href="/api/calendar/google/connect">{t("connectGoogle")}</Link>
              </Button>
            )}
          </CalendarRow>
          <CalendarRow title={t("calendarLink")} hint={t("calendarLinkHint")}>
            {icsLink || icsActive ? (
              <Button variant="quiet" size="sm" onClick={revokeIcsLink} disabled={isPending}>
                {t("revokeIcs")}
              </Button>
            ) : (
              <Button variant="soft" size="sm" onClick={generateIcsLink} disabled={isPending}>
                {t("generateIcs")}
              </Button>
            )}
            {icsLink ? <Input value={icsLink} readOnly aria-label={t("calendarLink")} onFocus={(e) => e.target.select()} className={cn(fieldClass, "basis-full")} /> : null}
          </CalendarRow>
        </div>
      )}
    </section>
  );
}
