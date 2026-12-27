"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { ChevronRight, CircleAlert, CircleCheck, Compass, CornerUpLeft, CornerUpRight, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { GirihPattern } from "@/components/design/girih-pattern";
import { KaabaIcon } from "@/components/icons/islamic-icons";
import { useDistrictLabel } from "@/components/layout/app-header";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { DIVIDER, ROW } from "@/components/settings/location-prayer-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { angleDelta, qiblaFor } from "@/lib/qibla";
import { cn } from "@/lib/utils";
import { QiblaDial } from "./qibla-dial";
import { useQiblaCompass } from "./use-qibla-compass";
import { useQiblaLabel } from "./use-qibla-label";

/** "0" = off. Personal, so sign-out clears it (back to on). */
const VIBRATE_KEY = "rp_qibla_vibrate";
const VIBRATE_EVENT = "rp:qibla-vibrate";
const subscribeNever = () => () => {};

export function QiblaContent() {
  const t = useTranslations("qibla");
  const locale = useLocale();
  const place = useDistrictLabel();
  const label = useQiblaLabel();
  const stored = useStoredLocation();
  // The server has no stored place: until hydration show the empty dial, not "choose a place".
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false);
  const canVibrate = useSyncExternalStore(subscribeNever, () => "vibrate" in navigator, () => false);
  const vibrate = useStoredRaw(VIBRATE_KEY, VIBRATE_EVENT) !== "0";
  const [sheetOpen, setSheetOpen] = useState(false);

  const qibla = useMemo(() => (stored ? qiblaFor(stored.lat, stored.lng) : null), [stored]);
  const onFacing = useCallback(() => {
    if (vibrate) navigator.vibrate?.(40);
  }, [vibrate]);
  const { status, reading, enable } = useQiblaCompass(qibla?.bearing ?? null, onFacing);

  const setVibrate = (on: boolean) => {
    try {
      if (on) localStorage.removeItem(VIBRATE_KEY);
      else localStorage.setItem(VIBRATE_KEY, "0");
    } catch {
      // Storage blocked: it stays on.
    }
    window.dispatchEvent(new Event(VIBRATE_EVENT));
  };

  const facing = reading?.facing ?? false;
  const words = qibla ? label(qibla.bearing) : null;
  const turn = qibla && reading ? Math.round(angleDelta(qibla.bearing, reading.heading)) : 0;
  const TurnIcon = turn < 0 ? CornerUpLeft : CornerUpRight;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 min-[1100px]:max-w-[960px]">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>
        <p className="rp-small text-rp-muted">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section
          aria-label={t("title")}
          data-testid="qibla-card"
          data-status={status}
          data-facing={facing}
          className={cn(
            "relative flex flex-col items-center gap-4 overflow-hidden rounded-rp-lg px-4 py-6 text-center transition-colors duration-200 motion-reduce:transition-none",
            facing ? "bg-rp-live text-rp-on-live" : "bg-rp-surface text-rp-ink",
          )}
        >
          <GirihPattern opacity={facing ? 0.12 : 0.05} />
          {mounted && !qibla ? (
            <div className="relative flex flex-col items-center gap-4 py-6">
              <span className="flex size-20 items-center justify-center rounded-rp-full bg-rp-accent-tint text-rp-icon">
                <KaabaIcon size={40} />
              </span>
              <p className="rp-body max-w-sm">{t("needPlace")}</p>
              <Button onClick={() => setSheetOpen(true)}>
                <MapPin aria-hidden />
                {t("choosePlace")}
              </Button>
            </div>
          ) : (
            <>
              <div className="relative w-full">
                <QiblaDial
                  bearing={qibla?.bearing ?? null}
                  heading={reading?.heading}
                  facing={facing}
                  label={words ? t("dialLabel", words) : undefined}
                />
              </div>
              {/* Room for two lines at any text size, so the dial does not move while the words change. */}
              <div className="relative flex min-h-[5.5rem] flex-col items-center justify-center gap-1">
                {words && reading ? (
                  facing ? (
                    <p className="rp-h2 flex items-center gap-2" data-testid="qibla-state">
                      <CircleCheck size={28} strokeWidth={2} aria-hidden className="shrink-0" />
                      {t("facing")}
                    </p>
                  ) : (
                    <>
                      <p className="rp-h2 flex items-center gap-2 tabular-nums" data-testid="qibla-state">
                        <TurnIcon size={28} strokeWidth={2} aria-hidden className="shrink-0 text-rp-icon" />
                        {t(turn < 0 ? "turnLeft" : "turnRight", { n: formatLocalizedNumber(Math.abs(turn), locale) })}
                      </p>
                      <p className="rp-small text-rp-muted">{t("turnHint")}</p>
                    </>
                  )
                ) : words ? (
                  <>
                    <p className="rp-h2" data-testid="qibla-state">
                      {words.direction}
                    </p>
                    <p className="rp-small text-rp-muted">{t("fromNorth", { degrees: words.degrees })}</p>
                  </>
                ) : null}
              </div>
              {/* Spoken only when it changes: the turning degrees would never stop. */}
              <p role="status" className="sr-only">
                {facing ? t("facing") : ""}
              </p>
              {words && status === "ask" ? (
                <Button size="lg" onClick={enable} className="relative">
                  <Compass aria-hidden />
                  {t("enable")}
                </Button>
              ) : null}
              {words && (status === "none" || status === "denied" || status === "calibrate") ? (
                <p className="rp-small relative max-w-md text-rp-muted" data-testid="qibla-no-sensor">
                  {t(status)}
                </p>
              ) : null}
              {reading?.poor && !facing ? (
                <p className="rp-small relative flex max-w-md items-start gap-2 rounded-rp-md bg-rp-gold-tint px-3 py-2 text-start text-rp-ink">
                  <CircleAlert size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-gold-text" />
                  {t("poor")}
                </p>
              ) : null}
            </>
          )}
        </section>

        <div className="flex flex-col gap-5">
          {qibla && words ? (
            <ul className="overflow-hidden rounded-rp-md bg-rp-surface" data-testid="qibla-details">
              <li className={DIVIDER}>
                <button type="button" onClick={() => setSheetOpen(true)} className={ROW}>
                  <span className="shrink-0">{t("place")}</span>
                  <span className="rp-small min-w-0 flex-1 truncate text-end text-rp-muted">{place}</span>
                  <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
                </button>
              </li>
              {(
                [
                  ["direction", words.direction],
                  ["angle", words.degrees],
                  ["distance", t("km", { n: formatLocalizedNumber(Math.round(qibla.km), locale, { useGrouping: true }) })],
                ] as const
              ).map(([key, value]) => (
                <li key={key} className={cn(DIVIDER, "rp-row flex min-h-[52px] items-center justify-between gap-4 px-4 py-2 text-rp-ink")}>
                  <span className="min-w-0">{t(key)}</span>
                  <span className="rp-small min-w-0 text-end text-rp-muted tabular-nums">{value}</span>
                </li>
              ))}
              {canVibrate && reading ? (
                <li className={cn(DIVIDER, "rp-row flex min-h-[52px] items-center justify-between gap-4 px-4 py-2 text-rp-ink")}>
                  <span id="qibla-vibrate" className="min-w-0">
                    {t("vibrate")}
                  </span>
                  <Switch checked={vibrate} onCheckedChange={setVibrate} aria-labelledby="qibla-vibrate" />
                </li>
              ) : null}
            </ul>
          ) : null}
          {qibla && qibla.km < 10 ? <p className="rp-small px-4 text-rp-muted">{t("near")}</p> : null}

          <section aria-labelledby="qibla-tips" className="space-y-2">
            <h2 id="qibla-tips" className="rp-caption px-4 text-rp-muted">
              {t("tipsTitle")}
            </h2>
            <ul className="rp-small list-disc space-y-2 rounded-rp-md bg-rp-surface py-4 pe-4 ps-9 text-rp-ink marker:text-rp-icon">
              {(["tipFlat", "tipCalibrate", "tipMetal", "tipNorth", "tipPrivate"] as const).map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <LocationSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}
