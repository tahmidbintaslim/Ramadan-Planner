"use client";

import { useState, useSyncExternalStore } from "react";
import { useMatches } from "@tanstack/react-router";
import { ChevronDown, MapPin, User } from "lucide-react";
import { Show } from "@clerk/tanstack-react-start";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { TextThemeButton } from "@/components/shared/accessibility-sidebar";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useHijriLabel } from "@/hooks/use-shell-day";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { banglaDate } from "@/lib/bangla-date";
import { districtById, districtName } from "@/lib/districts";
import { cn } from "@/lib/utils";
import { LUCIDE_STROKE, type NavLabelKey } from "./nav-items";
import { RemindersButton, roundButtonClass } from "./shell-actions";
import { UserMenu } from "./user-menu";

// The app's bars (v4).
// Compact / medium (below 835px), a 56 nav header: the date line (Footnote, secondary) over the location button
// (Title 2 + chevron, opens the location sheet) on Today, or the route's title elsewhere; trailing Text & Theme and
// Reminders, 44 each, and the Clerk menu when signed in.
// Regular, a 56 toolbar with a hairline rule: the location pill (tonal, 44), the date, then Text & Theme,
// Reminders and the account, 44 each, 48 side margins.

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** nav.* key shown in the header instead of the location. */
    shellTitle?: NavLabelKey;
  }
}

const subscribeNoop = () => () => {};

/** "শনিবার · ২০ ফেব্রুয়ারি" in the active locale. Client-only: it depends on the device clock. */
function useTodayCaption(locale: string): string | null {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  if (!mounted) return null;
  const tag = locale === "bn" ? "bn-BD-u-nu-beng" : "en-GB";
  const now = new Date();
  try {
    const weekday = new Intl.DateTimeFormat(tag, { weekday: "long" }).format(now);
    const date = new Intl.DateTimeFormat(tag, { day: "numeric", month: "long" }).format(now);
    return `${weekday} · ${date}`;
  } catch {
    return null;
  }
}

/** The place chosen on this device, in the UI language: the district, else the time-zone city for a device position (null before mount or when none). */
export function useDistrictLabel(): string | null {
  const locale = useLocale();
  const stored = useStoredLocation();
  const d = districtById(stored?.districtId);
  if (d) return districtName(d, locale);
  // A searched city's name, or for a device position the city of the phone's time zone ("Asia/Bangkok" → "Bangkok").
  if (stored?.label) return stored.label;
  return null;
}

function AccountButton() {
  const tAuth = useTranslations("auth");
  return (
    <>
      <Show when="signed-in">
        <span className="flex size-11 items-center justify-center">
          <UserMenu />
        </span>
      </Show>
      <Show when="signed-out">
        <Link href="/sign-in" aria-label={tAuth("login")} className={roundButtonClass}>
          <span className="flex size-8 items-center justify-center rounded-rp-full bg-rp-accent-tint text-rp-accent">
            <User size={18} strokeWidth={LUCIDE_STROKE} aria-hidden />
          </span>
        </Link>
      </Show>
    </>
  );
}

export function AppHeader() {
  const t = useTranslations("common");
  const tNav = useTranslations("nav");
  const tPrayer = useTranslations("prayer");
  const locale = useLocale();
  const titleKey = useMatches({
    select: (matches) => [...matches].reverse().find((m) => m.staticData?.shellTitle)?.staticData.shellTitle,
  });
  const caption = useTodayCaption(locale);
  const hijri = useHijriLabel(locale);
  const todayISO = useLocalTodayISO();
  // Day and month only: the line is short on phones.
  const bangla = locale === "bn" ? banglaDate(todayISO).split(" ", 2).join(" ") : null;
  // With very large text the line wraps between the dates, never inside one.
  const dateLine = caption && [caption, ...[bangla, hijri].map((d) => d?.replaceAll(" ", "\u00a0"))].filter(Boolean).join(" · ");
  const district = useDistrictLabel();
  const [sheetOpen, setSheetOpen] = useState(false);
  const placeLabel = district ?? t("chooseLocation");

  return (
    <header>
      {/* Compact / medium nav header; 688 = the 640 reading column plus its margins, so both share their edges. */}
      <div className="mx-auto max-w-[688px] pt-2 pr-1.5 pl-4 medium:pl-6 medium:pr-4 regular:hidden">
        {/* The dates have the full width to themselves: beside the buttons they took two lines. The height is
            reserved before mount so the layout does not shift. */}
        <p className="rp-caption min-h-5 text-rp-muted" data-testid="header-date">
          {dateLine}
        </p>
        <div className="flex min-h-11 items-center">
          <div className="flex min-w-0 flex-1 flex-col">
            {titleKey ? (
              <p className="rp-greeting truncate text-rp-ink">{tNav(titleKey)}</p>
            ) : (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                data-testid="today-location"
                aria-label={tPrayer("locationChange", { district: placeLabel })}
                className="-ml-1 flex min-h-11 max-w-full items-center gap-1 self-start rounded-rp-sm px-1 text-rp-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
              >
                <span aria-hidden="true" className="rp-greeting truncate" suppressHydrationWarning>
                  {placeLabel}
                </span>
                <ChevronDown size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0" />
              </button>
            )}
          </div>
          {/* Signed in, the account menu takes its place: text size and theme are also under More › Settings. */}
          <Show when="signed-out">
            <TextThemeButton />
          </Show>
          <RemindersButton />
          <Show when="signed-in">
            <span className="flex size-11 items-center justify-center">
              <UserMenu />
            </span>
          </Show>
        </div>
      </div>

      {/* Regular toolbar. */}
      <div className="hidden h-14 items-center gap-2 border-b border-rp-rule bg-rp-page px-12 regular:flex">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={tPrayer("locationChange", { district: placeLabel })}
          className="flex h-11 shrink-0 items-center gap-1 rounded-rp-input bg-rp-accent-tint px-3 text-rp-accent transition-colors hover:bg-rp-accent-tint/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
        >
          <MapPin size={16} strokeWidth={LUCIDE_STROKE} aria-hidden />
          <span aria-hidden="true" className="rp-caption" suppressHydrationWarning>
            {placeLabel}
          </span>
          <ChevronDown size={16} strokeWidth={LUCIDE_STROKE} aria-hidden />
        </button>
        <p className={cn("rp-small min-w-0 flex-1 truncate text-rp-muted")}>{dateLine}</p>
        <TextThemeButton />
        <RemindersButton />
        <AccountButton />
      </div>

      <LocationSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </header>
  );
}
