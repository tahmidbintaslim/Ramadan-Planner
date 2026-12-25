"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { Bell, CalendarClock, Clock, FileText, Heart, Info, Languages, LogIn, MapPin, Shield, Type, User, UserPlus } from "lucide-react";
import { version } from "../../../package.json";
import { listReminderRulesAction } from "@/actions/planner";
import { useDistrictLabel } from "@/components/layout/app-header";
import { useAuth } from "@/components/providers/auth-provider";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { useGuestReminderRules } from "@/lib/guest-reminders";
import { formatLocalizedNumber, localizeAsciiDigits } from "@/lib/locale-number";
import { track } from "@/lib/track";
import { GROUP, SettingsRow, rememberSettingsList } from "./settings-ui";

const subscribeNever = () => () => {};
const THEMES = ["light", "dark", "system", "auto"] as const;

/** How many reminders are switched on (this device's for a guest, the account's otherwise); null until known. */
function useRemindersOn(): number | null {
  const { isGuest, loading } = useAuth();
  const { data: guestRules } = useGuestReminderRules();
  const [serverCount, setServerCount] = useState<number | null>(null);
  useEffect(() => {
    if (loading || isGuest) return;
    let live = true;
    listReminderRulesAction()
      .then((res) => {
        if (live && res.ok) setServerCount(res.data.filter((r) => r.enabled).length);
      })
      .catch(() => {
        // The row still opens Reminders, which shows the error.
      });
    return () => {
      live = false;
    };
  }, [isGuest, loading]);
  if (loading) return null;
  return isGuest ? guestRules.filter((r) => r.enabled).length : serverCount;
}

/** Settings (Figma page 12, D2): a list of rows, each with its current value, that open their own screen. */
export function SettingsContent() {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const tA11y = useTranslations("accessibility");
  const tCalc = useTranslations("calc");
  const locale = useLocale();
  const router = useRouter();
  const { user, isGuest, loading } = useAuth();
  const { theme } = useTheme();
  const [clockFormat] = useClockFormat();
  const place = useDistrictLabel();
  const remindersOn = useRemindersOn();
  // The stored theme is only known in the browser.
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const themeKey = mounted ? THEMES.find((v) => v === theme) : undefined;

  useEffect(() => rememberSettingsList(router.history.location.state.__TSR_index), [router]);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>

      <ul className={GROUP}>
        <SettingsRow href="/settings/language" icon={Languages} label={t("language")} value={locale.startsWith("bn") ? "বাংলা" : "English"} />
        <SettingsRow href="/settings/appearance" icon={Type} label={tA11y("title")} value={themeKey ? tA11y(themeKey) : null} />
      </ul>

      <ul className={GROUP}>
        <SettingsRow href="/settings/prayer-times" icon={MapPin} label={tCalc("sectionTitle")} value={place ?? tCalc("chooseLocation")} />
        <SettingsRow href="/settings/time-format" icon={Clock} label={t("clockFormat")} value={t(clockFormat === "12h" ? "clockFormat12" : "clockFormat24")} />
        <SettingsRow
          href="/reminders"
          icon={Bell}
          label={tNav("remindersShort")}
          value={remindersOn === null ? null : remindersOn ? t("remindersOn", { count: formatLocalizedNumber(remindersOn, locale) }) : t("off")}
        />
        <SettingsRow href="/settings/connections" icon={CalendarClock} label={t("connections")} />
      </ul>

      <section aria-labelledby="settings-account" className="space-y-2">
        <h2 id="settings-account" className="rp-caption px-4 text-rp-muted">
          {t("account")}
        </h2>
        <ul className={GROUP}>
          {/* While sign-in is still loading the row must not call a signed-in user a guest. */}
          {loading || !isGuest ? (
            <SettingsRow href="/settings/account" icon={User} label={t("account")} value={user?.email} />
          ) : (
            <>
              <SettingsRow href="/sign-in" icon={LogIn} label={t("signInToSync")} />
              <SettingsRow href="/sign-up" icon={UserPlus} label={tAuth("signup")} onClick={() => track("signup_cta", "/settings")} />
            </>
          )}
        </ul>
        {!loading && isGuest ? <p className="rp-small rp-measure px-4 text-rp-muted">{t("guestNote")}</p> : null}
      </section>

      <ul className={GROUP}>
        <SettingsRow href="/settings/about" icon={Info} label={t("about")} />
        <SettingsRow href="/privacy" icon={Shield} label={t("privacy")} />
        <SettingsRow href="/terms" icon={FileText} label={t("terms")} />
        <SettingsRow href="/support" icon={Heart} label={tNav("support")} />
      </ul>

      <p className="rp-caption px-4 text-center text-rp-muted" data-testid="app-version">
        {t("versionLine", { appName: tCommon("appName"), version: localizeAsciiDigits(version, locale) })}
      </p>
    </div>
  );
}
