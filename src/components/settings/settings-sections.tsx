"use client";

import type { ComponentType } from "react";
import { FileText, Info, Mail, Sparkles } from "lucide-react";
import { version } from "../../../package.json";
import { useLocaleSwitch } from "@/components/layout/shell-actions";
import { AccessibilityControls } from "@/components/shared/accessibility-sidebar";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { CLOCK_FORMATS } from "@/lib/clock-format";
import { localizeAsciiDigits } from "@/lib/locale-number";
import { cn } from "@/lib/utils";
import { AccountScreen } from "./account-screen";
import { ConnectionsScreen } from "./connections-screen";
import { DIVIDER, LocationPrayerCard, ROW } from "./location-prayer-card";
import { ChoiceRows, GROUP, SettingsRow, SettingsScreen } from "./settings-ui";

function LanguageScreen() {
  const t = useTranslations("settings");
  const locale = useLocale();
  const { switchLocale, isPending } = useLocaleSwitch();
  return (
    <ChoiceRows
      name="language"
      label={t("language")}
      value={locale.startsWith("bn") ? "bn" : "en"}
      options={[
        { value: "bn", label: "বাংলা", lang: "bn" },
        { value: "en", label: "English", lang: "en" },
      ]}
      onChange={() => {
        if (!isPending) switchLocale();
      }}
    />
  );
}

function AppearanceScreen() {
  return <AccessibilityControls className="space-y-6 rounded-rp-md bg-rp-surface p-4" />;
}

/** 12-hour (default) or 24-hour clock, kept on this device; every time on every screen follows it. */
function TimeFormatScreen() {
  const t = useTranslations("settings");
  const [format, setFormat] = useClockFormat();
  return (
    <div className="space-y-2">
      <ChoiceRows
        name="clock-format"
        label={t("clockFormat")}
        value={format}
        options={CLOCK_FORMATS.map((f) => ({ value: f, label: t(f === "12h" ? "clockFormat12" : "clockFormat24") }))}
        onChange={setFormat}
      />
      {format === "12h" ? <p className="rp-small rp-measure px-4 text-rp-muted">{t("clockFormatHint")}</p> : null}
    </div>
  );
}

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

/** Each pushed settings screen: its title's message [namespace, key] and its content. */
export const SETTINGS_SECTIONS = {
  language: { title: ["settings", "language"], Content: LanguageScreen },
  appearance: { title: ["accessibility", "title"], Content: AppearanceScreen },
  "prayer-times": { title: ["calc", "sectionTitle"], Content: LocationPrayerCard },
  "time-format": { title: ["settings", "clockFormat"], Content: TimeFormatScreen },
  connections: { title: ["settings", "connections"], Content: ConnectionsScreen },
  account: { title: ["settings", "account"], Content: AccountScreen },
  about: { title: ["settings", "about"], Content: AboutScreen },
} as const satisfies Record<string, { title: readonly [string, string]; Content: ComponentType }>;
export type SettingsSectionId = keyof typeof SETTINGS_SECTIONS;

export function isSettingsSection(id: string): id is SettingsSectionId {
  return Object.hasOwn(SETTINGS_SECTIONS, id);
}

export function SettingsSection({ id }: { id: SettingsSectionId }) {
  const { title, Content } = SETTINGS_SECTIONS[id];
  const t = useTranslations();
  return (
    <SettingsScreen title={t(title.join("."))}>
      <Content />
    </SettingsScreen>
  );
}
