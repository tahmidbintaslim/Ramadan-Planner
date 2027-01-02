"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ChevronRight, CircleAlert, CircleCheck, Compass, CornerUpLeft, CornerUpRight, LocateFixed, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { GirihPattern } from "@/components/design/girih-pattern";
import { KaabaIcon } from "@/components/icons/islamic-icons";
import { useDistrictLabel } from "@/components/layout/app-header";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { DIVIDER, ROW } from "@/components/settings/location-prayer-card";
import { DISCLOSURES, Disclosure } from "@/components/shared/disclosure";
import { Button } from "@/components/ui/button";
import { FocusSafeButton } from "@/components/ui/focus-safe-button";
import { SegmentThumb } from "@/components/ui/segment-thumb";
import { Switch } from "@/components/ui/switch";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { angleDelta, qiblaFor } from "@/lib/qibla";
import { cn } from "@/lib/utils";
import { QiblaDial } from "./qibla-dial";
import type { MapView, QiblaMap as QiblaMapType } from "./qibla-map";
import { useMovement } from "./use-movement";
import { useQiblaCompass } from "./use-qibla-compass";
import { useQiblaLabel } from "./use-qibla-label";

/** "0" = off. Personal, so sign-out clears it (back to on). */
const VIBRATE_KEY = "rp_qibla_vibrate";
const VIBRATE_EVENT = "rp:qibla-vibrate";
const subscribeNever = () => () => {};
/** A mouse or a trackpad: no compass to wait for. */
const isComputer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Map or compass: both show the same direction. */
function ViewSwitch({ value, onChange }: { value: "map" | "dial"; onChange: (view: "map" | "dial") => void }) {
  const t = useTranslations("qibla");
  const views = ["map", "dial"] as const;
  return (
    <div role="radiogroup" aria-label={t("viewLabel")} className="relative grid min-h-[50px] w-full grid-cols-2 rounded-rp-input border border-rp-input bg-rp-accent-tint p-0.5">
      <SegmentThumb index={views.indexOf(value)} count={2} />
      {views.map((view) => (
        <FocusSafeButton
          key={view}
          type="button"
          role="radio"
          aria-checked={value === view}
          onClick={() => onChange(view)}
          className={cn(
            "rp-callout relative rounded-rp-sm px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
            value === view ? "font-semibold text-rp-ink" : "text-rp-muted hover:text-rp-ink",
          )}
        >
          {t(view === "map" ? "mapTab" : "dialTab")}
        </FocusSafeButton>
      ))}
    </div>
  );
}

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
  const [chosenView, setView] = useState<"map" | "dial" | null>(null);
  // Where the map was moved to, until another place is chosen. `jump` puts it there.
  const placeKey = `${stored?.lat},${stored?.lng}`;
  const [moved, setMoved] = useState<(MapView & { from: string; jump: number }) | null>(null);
  const centre = moved?.from === placeKey ? moved : null;
  const moveTo = (view: MapView, jump = 0) => {
    setView("map");
    setMoved((last) => ({ ...view, from: placeKey, jump: (last?.jump ?? 0) + jump }));
  };
  // On the map the direction is that of the place in its middle.
  const shown = useMemo(() => (chosenView === "map" && centre ? qiblaFor(centre.lat, centre.lng) : qibla), [chosenView, centre, qibla]);
  const { status, reading: compass, enable } = useQiblaCompass(shown?.bearing ?? null, onFacing);
  const noCompass = status === "none" || status === "denied";

  // A phone's compass turns the dial by itself. Without one (a computer) the map is what helps: see your own street.
  const computer = useSyncExternalStore(subscribeNever, isComputer, () => false);
  const view = chosenView ?? (!compass && (noCompass || computer) ? "map" : "dial");
  const [QiblaMap, setQiblaMap] = useState<typeof QiblaMapType | null>(null);
  const wantsMap = mounted && qibla !== null && view === "map";
  useEffect(() => {
    if (wantsMap && !QiblaMap) void import("./qibla-map").then((m) => setQiblaMap(() => m.QiblaMap), () => setView("dial"));
  }, [wantsMap, QiblaMap]);

  // Which way the user faces: the compass, else what they set with the slider, else the way they move.
  const movement = useMovement((place) => moveTo({ ...place, zoom: 17 }, 1));
  const [hand, setHand] = useState<number | null>(null);
  const heading = compass?.heading ?? (view === "dial" && noCompass ? hand : null) ?? movement.heading;
  const reading =
    compass ?? (heading !== null && shown ? { heading, facing: Math.abs(angleDelta(shown.bearing, heading)) <= 5, poor: false } : null);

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
  const words = shown ? label(shown.bearing) : null;
  const turn = shown && reading ? Math.round(angleDelta(shown.bearing, reading.heading)) : 0;
  const TurnIcon = turn < 0 ? CornerUpLeft : CornerUpRight;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 min-[1100px]:max-w-[960px]">
      <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>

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
              <div className="relative w-full text-rp-ink">
                <ViewSwitch value={view} onChange={setView} />
              </div>
              <div className="relative w-full">
                {view === "map" ? (
                  QiblaMap && stored ? (
                    <QiblaMap
                      key={`${placeKey} ${locale} ${moved?.jump ?? 0}`}
                      start={centre ?? { lat: stored.lat, lng: stored.lng }}
                      heading={reading?.heading ?? null}
                      onMoved={moveTo}
                    />
                  ) : (
                    <div className="h-[min(52dvh,420px)] min-h-[280px] rounded-rp-md bg-rp-accent-tint" />
                  )
                ) : (
                  <QiblaDial
                    bearing={qibla?.bearing ?? null}
                    heading={reading?.heading}
                    facing={facing}
                    label={words ? t("dialLabel", words) : undefined}
                  />
                )}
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
                      {view === "dial" ? <p className="rp-small text-rp-muted">{t("turnHint")}</p> : null}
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
                {facing ? t("facing") : centre && !reading ? words?.direction : ""}
              </p>
              {words && status === "ask" ? (
                <Button size="lg" onClick={enable} className="relative">
                  <Compass aria-hidden />
                  {t("enable")}
                </Button>
              ) : null}
              {words && view === "map" ? (
                <>
                  <p className={cn("rp-small relative max-w-md", facing ? "text-rp-on-live" : "text-rp-muted")}>{t(movement.place && !compass ? "locating" : "mapHint")}</p>
                  <Button variant="soft" onClick={movement.start} className="relative">
                    <LocateFixed aria-hidden />
                    {t("locate")}
                  </Button>
                  {movement.failed ? (
                    <p role="alert" className="rp-small relative max-w-md text-rp-ink">
                      {t("locateFailed")}
                    </p>
                  ) : null}
                </>
              ) : words && (noCompass || status === "calibrate") ? (
                <p className={cn("rp-small relative max-w-md", facing ? "text-rp-on-live" : "text-rp-muted")} data-testid="qibla-no-sensor">
                  {t(status)}
                </p>
              ) : null}
              {words && view === "dial" && noCompass ? (
                <label className="relative flex w-full max-w-md flex-col gap-1 text-start">
                  <span className="rp-small flex justify-between gap-4">
                    <span>{t("facingNow")}</span>
                    <span>{heading === null ? "" : label(heading).direction}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={Math.round(heading ?? 0)}
                    onChange={(e) => setHand(Number(e.target.value))}
                    aria-valuetext={heading === null ? t("notSet") : label(heading).direction}
                    className={cn("h-11 w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus", facing ? "accent-rp-on-live" : "accent-rp-accent")}
                  />
                </label>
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
                  // With a compass the card shows how far to turn; without one it already says these two.
                  ...(reading ? [["direction", label(qibla.bearing).direction] as const, ["angle", label(qibla.bearing).degrees] as const] : []),
                  ["distance", t("km", { n: formatLocalizedNumber(Math.round(qibla.km), locale, { useGrouping: true }) })],
                ] as const
              ).map(([key, value]) => (
                <li key={key} className={cn(DIVIDER, "rp-row flex min-h-[52px] items-center justify-between gap-4 px-4 py-2 text-rp-ink")}>
                  <span className="min-w-0">{t(key)}</span>
                  <span className="rp-small min-w-0 text-end text-rp-muted tabular-nums">{value}</span>
                </li>
              ))}
              {canVibrate && compass ? (
                <li className={cn(DIVIDER, "rp-row flex min-h-[52px] items-center justify-between gap-4 px-4 text-rp-ink")}>
                  <span id="qibla-vibrate" className="min-w-0">
                    {t("vibrate")}
                  </span>
                  <Switch checked={vibrate} onCheckedChange={setVibrate} aria-labelledby="qibla-vibrate" />
                </li>
              ) : null}
            </ul>
          ) : null}
          {noCompass || computer ? (
            <section aria-labelledby="qibla-phone" className="hidden items-center gap-4 rounded-rp-md bg-rp-surface p-4 regular:flex" data-testid="qibla-phone">
              {/* Dark squares on white in both themes, or cameras cannot read it. The code is https://ramadan.tahmid.space/qibla. */}
              <img src="/qr-qibla.svg" alt="" width={112} height={112} className="size-28 shrink-0 rounded-rp-sm bg-white" />
              <div className="space-y-1">
                <h2 id="qibla-phone" className="rp-row font-semibold text-rp-ink">{t("phoneTitle")}</h2>
                <p className="rp-small text-rp-muted">{t("phoneBody")}</p>
              </div>
            </section>
          ) : null}
          {qibla && qibla.km < 10 ? <p className="rp-small px-4 text-rp-muted">{t("near")}</p> : null}

          <div className={DISCLOSURES}>
            <Disclosure title={t("tipsTitle")}>
              <ul className="rp-small list-disc space-y-2 ps-5 text-rp-ink marker:text-rp-icon">
                {(["tipFlat", "tipCalibrate", "tipMetal", "tipNorth", "tipPrivate"] as const).map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ul>
            </Disclosure>
          </div>
        </div>
      </div>
      <LocationSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}
