"use client";

import type { ComponentType } from "react";
import { FileText, Info, Mail, Sparkles } from "lucide-react";
import { version } from "../../../package.json";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { localizeAsciiDigits } from "@/lib/locale-number";
import { SETTINGS_SECTION_TITLES, type SettingsSectionId } from "@/lib/settings-popup";
import { cn } from "@/lib/utils";
import { AccountScreen } from "./account-screen";
import { DIVIDER, LocationPrayerCard, ROW } from "./location-prayer-card";
import { GROUP, SettingsRow, SettingsScreen } from "./settings-ui";

function AboutScreen() {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  return (
    <>
      <div className="space-y-2 rounded-rp-md bg-rp-surface p-4">
        <h2 className="rp-h2 text-rp-ink">{tCommon("appName")}</h2>
        <p className="rp-body rp-measure text-rp-muted">{tCommon("metaDescription")}</p>
      </div>
      <ul className={GROUP}>
        <SettingsRow href="/features" icon={Sparkles} label={t("features")} />
        <SettingsRow href="/contact" icon={Mail} label={t("contact")} />
        <SettingsRow href="/terms" icon={FileText} label={t("terms")} />
        <li className={cn(DIVIDER, ROW, "hover:bg-transparent")}>
          <Info size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
          <span className="min-w-0 flex-1">{t("version")}</span>
          <span className="rp-callout text-rp-muted">{localizeAsciiDigits(version, locale)}</span>
        </li>
      </ul>
    </>
  );
}

/** What each settings screen shows, as a page (/settings/account) or in the popup. */
export const SETTINGS_SCREENS: Record<SettingsSectionId, ComponentType> = {
  "prayer-times": LocationPrayerCard,
  account: AccountScreen,
  about: AboutScreen,
};

export function SettingsSection({ id }: { id: SettingsSectionId }) {
  const Content = SETTINGS_SCREENS[id];
  const t = useTranslations();
  return (
    <SettingsScreen title={t(SETTINGS_SECTION_TITLES[id].join("."))}>
      <Content />
    </SettingsScreen>
  );
}
