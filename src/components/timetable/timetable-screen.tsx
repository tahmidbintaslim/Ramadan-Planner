"use client";

import { track } from "@/lib/track";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useClockWhen } from "@/components/prayer/use-prayer-phase";
import { useCalcSource } from "@/components/prayer/use-calc-source";
import { toast } from "sonner";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { SegmentThumb } from "@/components/ui/segment-thumb";
import { Skeleton } from "@/components/ui/skeleton";
import { PrintIcon, ShareIcon } from "@/components/icons/islamic-icons";
import { oddNightStartingAfter } from "@/lib/ramadan-nights";
import { todayISOInZone } from "@/lib/prayer-phase";
import { BD_TIME_ZONE, locationFromDistrict, readStoredLocation, subscribeStoredLocation, writeStoredLocation } from "@/lib/user-location";
// The stored location's coordinates and zone, else Dhaka's (never the device zone); no geolocation on this public page.
import { screenTimetableUrl, timetableUrl, useCached } from "@/lib/data-cache";
import { districtById, districtName, type District } from "@/lib/districts";
import { Link } from "@/components/shared/link";
import { ShareCardButton } from "@/components/prayer/share-card-button";
import { MoonNotice } from "@/components/shared/moon-notice";
import { moonOfMonth, moonToday } from "@/lib/moon";
import { usePlaceSeed } from "@/lib/place-seed";
import { ReportTimeRow } from "@/components/prayer/report-time-row";
import { usePlaceSaved } from "@/hooks/use-place-saved";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { useClockFormat } from "@/hooks/use-clock-format";
import { longDateOf } from "@/components/today/home-overview";
import type { RamadanTimetable, TimetableDay } from "@/lib/ramadan-timetable";
import { TIMETABLE_GRID, TimetableRow } from "./timetable-row";
import {
  DECADES,
  type Locale,
  dateRange,
  ddmmyyyyToISO,
  decadeDays,
  defaultDecade,
  digits,
  formatClock,
  formatDayMonth,
  formatRange,
  isRamadanNow,
  rowState,
} from "./timetable-logic";

const linkClass = "rp-callout inline-flex min-h-11 items-center text-rp-accent underline-offset-4 hover:underline";
/** One column, then the table beside today's card and the controls (as Today splits, from 1000 px); one column in print. */
const COLUMNS =
  "space-y-4 min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)] min-[1000px]:items-start min-[1000px]:gap-6 min-[1000px]:space-y-0 print:block";

type WeekdayKey = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

/**
 * The visitor's place's timetable, else Dhaka's. `district`: a district's own public page; it shows `initial` (from its
 * loader, null when the source failed) for that district whatever place the visitor stored.
 */
export function TimetableScreen({ initial = null, district }: { initial?: RamadanTimetable | null; district?: District }) {
  const t = useTranslations("timetablePage");
  const placeSaved = usePlaceSaved();
  const takeDistrict = (d: District) => {
    const loc = locationFromDistrict(d);
    writeStoredLocation(loc);
    placeSaved(loc);
  };
  const locale = useLocale() as Locale;
  const tCard = useTranslations("shareCard");
  const calcSource = useCalcSource();
  const [clockFormat] = useClockFormat();

  const stored = useStoredLocation();
  const [decade, setDecade] = useState<number | null>(null);
  // Shared data cache: a revisit (or a hover-preloaded visit) renders the table at once.
  const seed = usePlaceSeed();
  const seededPlace = seed?.settings?.place ?? null;
  const seededUrl = seed && !district ? timetableUrl(seededPlace?.tz ?? BD_TIME_ZONE, seededPlace, seed.settings?.hijriAdjust ?? 0) : null;
  const url = useSyncExternalStore(subscribeStoredLocation, () => (district ? null : screenTimetableUrl()), () => seededUrl);
  // The server's rows (place seed) show while hydrating, then stay from the same cache entry.
  const { data, error, retry } = useCached<RamadanTimetable>(url);
  const timetable = data ?? (district ? initial : null);
  const status: "loading" | "ready" | "error" = timetable ? "ready" : error ? "error" : "loading";

  // The caption names the stored district, else Dhaka (the default), in the UI language; a GPS-only location keeps
  // the server's label.
  const placeLabel = useMemo(() => {
    if (district) return districtName(district, locale);
    if (!timetable) return null;
    const d = districtById(stored?.districtId ?? (stored ? undefined : "dhaka"));
    return d ? districtName(d, locale) : (stored?.label ?? null);
  }, [timetable, locale, district, stored]);
  const days = timetable?.days ?? [];
  // Live, so the marked row moves at the place's midnight.
  const zone = timetable?.timezone ?? BD_TIME_ZONE;
  const now = useClockWhen((d) => todayISOInZone(d, zone), seed ? new Date(seed.now) : undefined);
  const todayISO = timetable ? todayISOInZone(now, zone) : "";
  const activeDecade = decade ?? (timetable ? defaultDecade(days, todayISO) : 0);
  const range = dateRange(days);
  const duringRamadan = timetable ? isRamadanNow(days, todayISO) : false;
  const moon = timetable?.moon;
  const shownMoon = moonOfMonth(moon, days[0] && ddmmyyyyToISO(days[0].gregorianDate));
  const moonSettled = Boolean(shownMoon?.startConfirmed && shownMoon.endConfirmed);
  const calculated = days.filter((d) => d.calculated).map((d) => formatDayMonth(ddmmyyyyToISO(d.gregorianDate), locale));
  const source = calcSource(timetable?.calc, timetable?.source, false, timetable?.adjusted) ?? calcSource({ method: 1, school: 1 })!;
  // Shared links open the district's own page (its times show without choosing a place first).
  const path = useSyncExternalStore(
    subscribeStoredLocation,
    () => {
      const id = district?.id ?? readStoredLocation()?.districtId;
      return id ? `/sehri-iftar/${id}` : "/timetable";
    },
    () => (district ? `/sehri-iftar/${district.id}` : "/timetable"),
  );
  // The picture shows today's fast in Ramadan, otherwise the first one.
  const cardDay = days.find((d) => rowState(d, todayISO) === "today") ?? days[0];
  const card = cardDay && {
    title: duringRamadan ? tCard("today") : tCard("ramadan", { year: digits(cardDay.gregorianDate.slice(-4), locale) }),
    place: placeLabel ?? timetable!.location,
    date: `${t("rozaLabel", { day: digits(cardDay.day, locale) })} · ${longDateOf(new Date(`${ddmmyyyyToISO(cardDay.gregorianDate)}T12:00:00Z`), "UTC", locale)}`,
    sehri: { label: t("sehriEnds"), time: formatClock(cardDay.sehri, locale, clockFormat) },
    iftar: { label: t("iftar"), time: formatClock(cardDay.iftar, locale, clockFormat) },
    source,
    note: (duringRamadan ? moon && moonToday(moon, todayISO).expected : !shownMoon?.startConfirmed) ? tCard("moon") : "",
  };

  const rowLabels = useCallback(
    (d: TimetableDay) => ({
      // Short weekdays: "বৃহস্পতি" was cut to "বৃহস্পতি · ১১ …" at 360 px.
      weekday: t(`weekdaysShort.${d.weekday}` as `weekdaysShort.${WeekdayKey}`),
      sehri: t("sehri"),
      iftar: t("iftar"),
      today: t("today"),
      oddNight: oddNightStartingAfter(d.day) !== null ? t("oddNight", { n: digits(oddNightStartingAfter(d.day)!, locale) }) : null,
      roza: t("rozaLabel", { day: digits(d.day, locale) }),
    }),
    [t, locale],
  );

  async function share() {
    track("timetable_share");
    const url = `${window.location.origin}${path}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: t("title"), text: t("shareText"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t("linkCopied"));
    } catch (e) {
      // The visitor closing the share sheet is not an error.
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast.error(t("shareError"));
    }
  }

  return (
    <div data-timetable-print className="mx-auto w-full max-w-2xl space-y-6 min-[1000px]:max-w-none print:max-w-none print:text-black">
      <div className="space-y-1">
        <h1 className="rp-h1 text-rp-ink min-[1000px]:rp-large-title print:text-black">{district ? t("districtTitle", { district: placeLabel!, year: digits(days[0]?.gregorianDate.slice(-4) ?? "", locale) }) : t("title")}</h1>
        {timetable && range ? (
          <p className="rp-small text-rp-muted print:text-black" data-testid="timetable-caption">
            {t(moonSettled ? "captionConfirmed" : "caption", { location: placeLabel ?? timetable.location, range: formatRange(range, locale) })}
          </p>
        ) : null}
        <p className="hidden rp-small print:block">{timetable ? t("printHeading", { year: digits(timetable.hijriYear, locale) }) : null}</p>
      </div>
      <MoonNotice moon={moon} todayISO={todayISO} />

      {status === "loading" ? (
        <div role="status" aria-label={t("loading")} className={COLUMNS}>
          <div className="space-y-4">
            <Skeleton className="h-11 rounded-rp-input" />
            <Skeleton className="h-[520px] rounded-rp-lg" />
          </div>
          <Skeleton className="hidden h-60 rounded-rp-lg min-[1000px]:block" />
        </div>
      ) : null}

      {status === "error" ? (
        <Card className="items-center px-5 text-center">
          <p className="rp-body text-rp-muted">{t("error")}</p>
          <Button variant="soft" onClick={retry}>
            {t("retry")}
          </Button>
        </Card>
      ) : null}

      {status === "ready" && timetable ? (
        <div className={COLUMNS}>
          <div className="min-w-0 space-y-4">
            {/* HIG segmented control (Figma page 12, D4): the visible label is the short name, the accessible name the
                full one (it starts with the visible text). */}
            <div role="group" aria-label={t("decades")} className="relative grid min-h-[50px] grid-cols-3 rounded-rp-input border border-rp-input bg-rp-accent-tint p-0.5 print:hidden">
              <SegmentThumb index={activeDecade} count={DECADES.length} />
              {DECADES.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={activeDecade === i}
                  aria-label={t(d.id)}
                  onClick={() => setDecade(i)}
                  data-decade={d.id}
                  className={cn(
                    "rp-small relative min-w-0 truncate rounded-rp-sm px-1 text-[min(0.9375rem,4.6vw)]! font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
                    activeDecade === i ? "text-rp-ink" : "text-rp-muted hover:text-rp-ink",
                  )}
                >
                  {t(`${d.id}Short`)}
                </button>
              ))}
            </div>

            <Card className="gap-0 overflow-hidden rounded-rp-lg py-0 print:rounded-none print:shadow-none">
              <div
                aria-hidden="true"
                className={cn(TIMETABLE_GRID, "rp-caption grid gap-x-2 border-b min-[360px]:gap-x-3 border-rp-rule px-3 min-[360px]:px-4 py-2 text-rp-muted print:text-black")}
              >
                <span>{t("rozaShort")}</span>
                <span>{t("date")}</span>
                <span className="text-end">{t("sehri")}</span>
                <span className="text-end">{t("iftar")}</span>
              </div>
              {DECADES.map((d, i) => (
                <section
                  key={d.id}
                  aria-label={t(d.id)}
                  data-decade-panel={d.id}
                  // Only a chosen period rises in; the first one is simply there.
                  className={activeDecade === i ? cn("block", decade !== null && "rp-panel-in") : "hidden print:block"}
                >
                  <h2 className="hidden px-4 pt-4 text-[1rem] font-semibold print:block">{t(d.id)}</h2>
                  <ol className="divide-y divide-rp-rule print:divide-neutral-300">
                    {decadeDays(days, i).map((day) => (
                      <TimetableRow key={day.day} day={day} state={rowState(day, todayISO)} locale={locale} labels={rowLabels(day)} />
                    ))}
                  </ol>
                </section>
              ))}
            </Card>

            {calculated.length > 0 ? (
              <p className="rp-caption rp-measure text-rp-muted print:max-w-none print:text-black">{t("calculatedNote", { dates: calculated.join(", ") })}</p>
            ) : null}
            {/* On paper there is no Settings page to look it up. */}
            <p className="hidden rp-caption print:block">{t(moonSettled ? "sourceConfirmed" : "source", { source })}</p>
          </div>

          <aside aria-label={card?.title} className="min-w-0 space-y-4 min-[1000px]:sticky min-[1000px]:top-8 print:hidden">
            {/* Beside the table on wide screens only: on a phone the highlighted row already says this. */}
            {card ? (
              <Card className="hidden gap-4 px-5 min-[1000px]:flex" data-testid="timetable-day-card">
                <div className="space-y-1">
                  <h2 className="rp-h2 text-rp-ink">{card.title}</h2>
                  <p className="rp-small text-rp-muted">{card.date}</p>
                </div>
                <dl className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
                  {[card.sehri, card.iftar].map((time) => (
                    <div key={time.label} className="rounded-rp-md bg-rp-accent-tint px-4 py-3">
                      <dt className="rp-caption text-rp-muted">{time.label}</dt>
                      <dd className="rp-h2 tabular-nums text-rp-ink">{time.time}</dd>
                    </div>
                  ))}
                </dl>
                {card.note ? <p className="rp-caption text-rp-muted">{card.note}</p> : null}
              </Card>
            ) : null}

            <div className="flex flex-wrap gap-2 print:hidden [&>button]:grow [&>button]:px-2.5">
              <ShareCardButton card={card ?? null} path={path} />
              <Button variant="soft" onClick={share}>
                <ShareIcon />
                {t("share")}
              </Button>
              {/* Nobody prints from a phone, and there it took a row of its own. */}
              <Button variant="outline" onClick={() => window.print()} className="max-[639px]:hidden">
                <PrintIcon />
                {t("print")}
              </Button>
            </div>
            <div className="flex flex-wrap gap-x-6 print:hidden">
              {district ? (
                <Link href="/today" onClick={() => takeDistrict(district)} className={linkClass}>
                  {t("useDistrict", { district: placeLabel! })}
                </Link>
              ) : null}
              <Link href="/sehri-iftar" className={linkClass}>
                {t("allDistricts")}
              </Link>
            </div>
            {/* A district's public page: its reader may never open the app's Settings, where this row is. */}
            {district ? (
              <div className="overflow-hidden rounded-rp-md bg-rp-surface print:hidden">
                <ReportTimeRow place={placeLabel!} source={() => source} />
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
