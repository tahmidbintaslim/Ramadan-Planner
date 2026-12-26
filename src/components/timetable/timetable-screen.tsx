"use client";

import { ReportTimeLink } from "@/components/prayer/report-time-link";
import { track } from "@/lib/track";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useClockWhen } from "@/components/prayer/use-prayer-phase";
import { useCalcSource } from "@/components/prayer/use-calc-source";
import { toast } from "sonner";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { ShareIcon } from "@/components/icons/islamic-icons";
import { Printer } from "lucide-react";
import { oddNightStartingAfter } from "@/lib/ramadan-nights";
import { todayISOInZone } from "@/lib/prayer-phase";
import { BD_TIME_ZONE, locationFromDistrict, readStoredLocation, subscribeStoredLocation, writeStoredLocation } from "@/lib/user-location";
// The stored location's coordinates and zone, else Dhaka's (never the device zone); no geolocation on this public page.
import { screenTimetableUrl, timetableUrl, useCached } from "@/lib/data-cache";
import { districtById, districtName, type District } from "@/lib/districts";
import { Link } from "@/components/shared/link";
import { ShareCardButton } from "@/components/prayer/share-card-button";
import { usePlaceSeed } from "@/lib/place-seed";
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
  formatRange,
  isRamadanNow,
  rowState,
} from "./timetable-logic";

const linkClass = "rp-callout inline-flex min-h-11 items-center text-rp-accent underline-offset-4 hover:underline";

type WeekdayKey = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";

/**
 * The visitor's place's timetable, else Dhaka's. `district`: a district's own public page; it shows `initial` (from its
 * loader, null when the source failed) for that district whatever place the visitor stored.
 */
export function TimetableScreen({ initial = null, district }: { initial?: RamadanTimetable | null; district?: District }) {
  const t = useTranslations("timetablePage");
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
    note: duringRamadan ? "" : tCard("moon"),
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
    <div data-timetable-print className="mx-auto w-full max-w-2xl space-y-4 print:max-w-none print:text-black">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink print:text-black">{district ? t("districtTitle", { district: placeLabel!, year: digits(days[0]?.gregorianDate.slice(-4) ?? "", locale) }) : t("title")}</h1>
        {timetable && range ? (
          <p className="rp-small text-rp-muted print:text-black" data-testid="timetable-caption">
            {t("caption", { location: placeLabel ?? timetable.location, range: formatRange(range, locale) })}
          </p>
        ) : null}
        {timetable && !duringRamadan ? <p className="rp-small text-rp-muted print:hidden">{t("nextRamadan")}</p> : null}
        <p className="hidden rp-small print:block">{timetable ? t("printHeading", { year: digits(timetable.hijriYear, locale) }) : null}</p>
      </div>

      {status === "loading" ? (
        <div role="status" aria-label={t("loading")} className="space-y-3">
          <div className="flex gap-2">
            {DECADES.map((d) => (
              <Skeleton key={d.id} className="h-10 w-32 rounded-rp-full" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-rp-lg" />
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
        <>
          {/* HIG segmented control (Figma page 12, D4): the visible label is the short name, the accessible name the
              full one (it starts with the visible text). */}
          <div role="group" aria-label={t("decades")} className="grid h-11 grid-cols-3 rounded-rp-input bg-rp-accent-tint p-0.5 print:hidden">
            {DECADES.map((d, i) => (
              <button
                key={d.id}
                type="button"
                aria-pressed={activeDecade === i}
                aria-label={t(d.id)}
                onClick={() => setDecade(i)}
                data-decade={d.id}
                className={cn(
                  "rp-small min-w-0 truncate rounded-[7px] px-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
                  activeDecade === i ? "bg-rp-surface text-rp-ink shadow-sm" : "text-rp-muted hover:text-rp-ink",
                )}
              >
                {t(`${d.id}Short`)}
              </button>
            ))}
          </div>

          <Card className="gap-0 overflow-hidden rounded-rp-lg py-0 print:rounded-none print:shadow-none">
            <div
              aria-hidden="true"
              className={cn(TIMETABLE_GRID, "rp-caption grid gap-x-3 border-b border-rp-rule px-4 py-2 text-rp-muted print:text-black")}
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
                className={activeDecade === i ? "block" : "hidden print:block"}
              >
                <h2 className="hidden px-4 pt-4 text-[16px] font-semibold print:block">{t(d.id)}</h2>
                <ol className="divide-y divide-rp-rule print:divide-neutral-300">
                  {decadeDays(days, i).map((day) => (
                    <TimetableRow key={day.day} day={day} state={rowState(day, todayISO)} locale={locale} labels={rowLabels(day)} />
                  ))}
                </ol>
              </section>
            ))}
          </Card>

          <p className="rp-caption text-rp-muted print:text-black">
            {t("tableNote")}{" "}
            {t("source", { source })}
            <span className="print:hidden"> · </span>
            <ReportTimeLink source={source} />
          </p>

          <div className="flex flex-wrap gap-3 print:hidden">
            <ShareCardButton card={card ?? null} path={path} />
            <Button variant="soft" onClick={share}>
              <ShareIcon />
              {t("share")}
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              {t("print")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-6 print:hidden">
            {district ? (
              <Link href="/today" onClick={() => writeStoredLocation(locationFromDistrict(district))} className={linkClass}>
                {t("useDistrict", { district: placeLabel! })}
              </Link>
            ) : null}
            <Link href="/sehri-iftar" className={linkClass}>
              {t("allDistricts")}
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}
