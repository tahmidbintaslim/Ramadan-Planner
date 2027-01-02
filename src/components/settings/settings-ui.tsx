"use client";

import { createContext, useContext, type MouseEvent, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { LUCIDE_STROKE, type NavIcon } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";
import { DIVIDER, ROW } from "./location-prayer-card";

export const GROUP = "overflow-hidden rounded-rp-md bg-rp-surface";

/** Set inside the settings popup: a row whose screen the popup can show opens there instead of leaving the page. */
const SettingsNavContext = createContext<((e: MouseEvent<HTMLAnchorElement>, href: string) => void) | null>(null);
export const SettingsNav = SettingsNavContext.Provider;

/** One settings row (Figma page 12, D2): icon, label, the current value and a chevron. */
export function SettingsRow({
  href,
  icon: Icon,
  label,
  value,
  onClick,
}: {
  href: string;
  icon: NavIcon;
  label: string;
  value?: string | null;
  onClick?: () => void;
}) {
  const open = useContext(SettingsNavContext);
  return (
    <li className={DIVIDER}>
      <Link
        href={href}
        onClick={(e) => {
          onClick?.();
          open?.(e, href);
        }}
        className={cn(ROW, "py-2")}
      >
        <Icon size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
        {/* Never narrower than its longest word: the value gives way instead. */}
        <span className="min-w-min flex-1">{label}</span>
        {value ? <span className="rp-callout max-w-[45%] truncate text-end text-rp-muted">{value}</span> : null}
        <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
      </Link>
    </li>
  );
}

/** History position of the settings list, so a screen's back link can step back to it instead of pushing it again. */
let listIndex: number | null = null;
export function rememberSettingsList(index: number) {
  listIndex = index;
}

/** A pushed settings screen: back to the list, the title, the content. */
export function SettingsScreen({ title, children }: { title: string; children: ReactNode }) {
  const t = useTranslations("settings");
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-8">
      <div>
        <Link
          href="/settings"
          aria-label={t("back")}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || listIndex === null) return;
            if (router.history.location.state.__TSR_index !== listIndex + 1) return;
            e.preventDefault();
            router.history.back();
          }}
          className="rp-row -ml-2 inline-flex min-h-11 items-center gap-1 rounded-rp-sm pe-2 text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
        >
          <ChevronLeft size={24} strokeWidth={LUCIDE_STROKE} aria-hidden />
          <span aria-hidden="true">{t("title")}</span>
        </Link>
        <h1 className="rp-large-title text-rp-ink">{title}</h1>
      </div>
      {children}
    </div>
  );
}

/** The result of a save or a connection: an error is announced at once, a success politely. */
export function StatusNote({ error, status }: { error?: string | null; status?: string | null }) {
  if (error) {
    return (
      <p role="alert" className="rp-small rounded-rp-md bg-destructive/10 px-4 py-3 text-destructive">
        {error}
      </p>
    );
  }
  return status ? (
    <p role="status" className="rp-small rounded-rp-md bg-rp-accent-tint px-4 py-3 text-rp-ink">
      {status}
    </p>
  ) : null;
}

/** One choice out of a few, as rows with a check. Native radios, so the arrow keys work. */
export function ChoiceRows<T extends string>({
  name,
  label,
  options,
  value,
  onChange,
}: {
  name: string;
  label: string;
  options: readonly { value: T; label: string; lang?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <ul role="radiogroup" aria-label={label} className={GROUP} data-testid={name}>
      {options.map((o) => (
        <li key={o.value} className={DIVIDER}>
          <label className={cn(ROW, "relative cursor-pointer py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-rp-focus")}>
            <input
              type="radio"
              name={name}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            <span lang={o.lang} className="min-w-0 flex-1">
              {o.label}
            </span>
            {value === o.value ? <Check size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" /> : null}
          </label>
        </li>
      ))}
    </ul>
  );
}
