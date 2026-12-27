"use client";

import { useState, useSyncExternalStore } from "react";
import { ChevronRight, CircleAlert, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { formatClock, type Locale } from "@/components/timetable/timetable-logic";
import { FocusSafeButton } from "@/components/ui/focus-safe-button";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useClockFormat } from "@/hooks/use-clock-format";
import { shellUrls } from "@/hooks/use-shell-day";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { rememberTimings } from "@/lib/auto-night";
import { fetchCached, useCached } from "@/lib/data-cache";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { ADJUSTABLE, TIME_ADJUST_LIMIT, applyTimeAdjust, parseTimeAdjust, type TimeAdjust } from "@/lib/time-adjust";
import { subscribeStoredLocation, writeStoredLocation, type StoredLocation } from "@/lib/user-location";
import type { TimingData } from "@/types/database";

/**
 * Settings: "Fine-tune times", the user's own minutes on top of the published times (src/lib/time-adjust.ts). They
 * belong to the stored place, so without one the row opens the location sheet first.
 */
export function TimeAdjustment() {
  const t = useTranslations("fineTune");
  const locale = useLocale();
  const stored = useStoredLocation();
  const [placeOpen, setPlaceOpen] = useState(false);
  const count = Object.keys(stored?.adjust ?? {}).length;

  const row = (
    <button
      type="button"
      onClick={stored ? undefined : () => setPlaceOpen(true)}
      data-testid="fine-tune-row"
      className="rp-row flex min-h-[52px] w-full items-center gap-4 rounded-rp-md bg-rp-surface px-4 py-2 text-left text-rp-ink transition-colors hover:bg-rp-accent-tint/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus"
    >
      <SlidersHorizontal size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
      <span className="min-w-0 flex-1">{t("title")}</span>
      <span className="rp-small max-w-2/5 text-end text-rp-muted">{count ? t("changed", { n: formatLocalizedNumber(count, locale) }) : t("off")}</span>
      <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
    </button>
  );
  if (!stored) {
    return (
      <>
        {row}
        <LocationSheet open={placeOpen} onOpenChange={setPlaceOpen} />
      </>
    );
  }
  return (
    <Sheet>
      <SheetTrigger asChild>{row}</SheetTrigger>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="max-h-[92dvh] gap-0 overflow-y-auto rounded-t-rp-xl border-0 bg-rp-page text-rp-ink regular:inset-auto regular:top-1/2 regular:left-1/2 regular:max-h-[94dvh] regular:w-[560px] regular:-translate-x-1/2 regular:-translate-y-1/2 regular:rounded-rp-xl"
      >
        <TimeAdjustmentSheet stored={stored} />
      </SheetContent>
    </Sheet>
  );
}

function TimeAdjustmentSheet({ stored }: { stored: StoredLocation }) {
  const t = useTranslations("fineTune");
  const tCommon = useTranslations("common");
  const tPrayer = useTranslations("prayer");
  const tSalah = useTranslations("salah");
  const locale = useLocale() as Locale;
  const [clock] = useClockFormat();
  // Today's times as published (the key without its corrections), to show what each step does.
  const url = useSyncExternalStore(subscribeStoredLocation, () => shellUrls().today.split("#")[0], () => null);
  const published = useCached<TimingData>(url).data?.prayerTimes;
  const adjust = stored.adjust ?? {};
  const times = published && applyTimeAdjust(published, adjust);

  const save = (next: TimeAdjust) => {
    writeStoredLocation({ ...stored, adjust: parseTimeAdjust(next), savedAt: new Date().toISOString() });
    // Auto Night keeps its own copy of today's times.
    fetchCached<TimingData>(shellUrls().today).then((data) => rememberTimings(data, "geo"), () => {});
  };
  const minutes = (n: number) => (n > 0 ? "+" : "") + formatLocalizedNumber(n, locale);
  const name = (key: (typeof ADJUSTABLE)[number]) => (key === "sehri" ? tPrayer("sehriEnds") : key === "maghrib" ? t("maghribIftar") : tSalah(key));

  return (
    <>
      <div className="sticky top-0 z-10 flex flex-col items-center bg-rp-elevated px-4 pt-2 pb-2">
        <span aria-hidden="true" className="h-[5px] w-9 rounded-full bg-rp-input regular:hidden" />
        <div className="flex w-full items-center">
          <FocusSafeButton
            type="button"
            onClick={() => save({})}
            disabled={!stored.adjust}
            className="rp-row flex h-11 min-w-16 items-center text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus disabled:text-rp-muted"
          >
            {t("reset")}
          </FocusSafeButton>
          <SheetTitle className="rp-headline flex-1 text-center text-rp-ink">{t("title")}</SheetTitle>
          <SheetPrimitive.Close className="rp-headline flex h-11 min-w-16 items-center justify-end text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus">
            {tCommon("done")}
          </SheetPrimitive.Close>
        </div>
      </div>
      <div className="space-y-4 px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] regular:px-8 regular:pb-8">
        <SheetDescription className="rp-small text-rp-muted">{t("intro")}</SheetDescription>
        <ul className="overflow-hidden rounded-rp-md bg-rp-surface">
          {ADJUSTABLE.map((key) => {
            const value = adjust[key] ?? 0;
            return (
              <li
                key={key}
                data-testid={`fine-tune-${key}`}
                className="relative flex min-h-[60px] flex-wrap items-center gap-x-2 gap-y-1 px-4 py-1.5 after:absolute after:right-0 after:bottom-0 after:left-4 after:h-px after:bg-rp-rule last:after:hidden"
              >
                {/* 7rem grows with the text size: large text on a small phone puts the stepper on its own line. */}
                <div className="flex-[1_0_7rem]">
                  <p className="rp-row text-rp-ink">{name(key)}</p>
                  {times ? <p className="rp-small text-rp-muted tabular-nums">{formatClock(times[key], locale, clock)}</p> : null}
                </div>
                <div className="ms-auto flex shrink-0 items-center gap-2">
                  <Button
                    variant="soft"
                    size="icon"
                    aria-label={t("earlier", { name: name(key) })}
                    aria-disabled={value <= -TIME_ADJUST_LIMIT}
                    className="aria-disabled:opacity-50"
                    onClick={() => value > -TIME_ADJUST_LIMIT && save({ ...adjust, [key]: value - 1 })}
                  >
                    <Minus aria-hidden />
                  </Button>
                  <output className="rp-row min-w-12 text-center tabular-nums" aria-label={t("value", { name: name(key), n: minutes(value) })}>
                    {minutes(value)}
                  </output>
                  <Button
                    variant="soft"
                    size="icon"
                    aria-label={t("later", { name: name(key) })}
                    aria-disabled={value >= TIME_ADJUST_LIMIT}
                    className="aria-disabled:opacity-50"
                    onClick={() => value < TIME_ADJUST_LIMIT && save({ ...adjust, [key]: value + 1 })}
                  >
                    <Plus aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        {(adjust.sehri ?? 0) > 0 || (adjust.maghrib ?? 0) < 0 ? (
          <p role="status" className="rp-small flex items-start gap-2 rounded-rp-md bg-rp-gold-tint px-3 py-2 text-rp-ink" data-testid="fine-tune-caution">
            <CircleAlert size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="mt-0.5 shrink-0 text-rp-gold-text" />
            {t("caution")}
          </p>
        ) : null}
        <p className="rp-small text-rp-muted" data-testid="fine-tune-limits">
          {t("limits")}
        </p>
      </div>
    </>
  );
}
