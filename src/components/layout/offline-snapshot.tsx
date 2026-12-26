import { useEffect } from "react";
import { useCalcSource } from "@/components/prayer/use-calc-source";
import { useQiblaLabel } from "@/components/qibla/use-qibla-label";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { shellUrls } from "@/hooks/use-shell-day";
import { useClockFormat } from "@/hooks/use-clock-format";
import { peekCached, screenTimetableUrl, subscribeDataCache } from "@/lib/data-cache";
import { districtById, districtName } from "@/lib/districts";
import { OFFLINE_SNAPSHOT_KEY } from "@/lib/offline-snapshot-key";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";
import { qiblaFor } from "@/lib/qibla";
import { readStoredLocation, subscribeStoredLocation } from "@/lib/user-location";
import type { TimingData } from "@/types/database";
import { longDateOf } from "@/components/today/home-overview";
import { ddmmyyyyToISO, digits, formatClock, formatDayMonth, type Locale } from "@/components/timetable/timetable-logic";

const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;

/**
 * Renders nothing: keeps the ready-to-show text for public/offline.html (saved times for the chosen place) in step
 * with the data cache, the place, the clock and the language. offline.html only picks today's entry and prints it.
 * Without a stored place, or before its times are here, nothing is kept: never another place's times.
 */
export function OfflineSnapshot() {
  const locale = useLocale() as Locale;
  const tTable = useTranslations("timetablePage");
  const tPrayer = useTranslations("prayer");
  const tSalah = useTranslations("salah");
  const tQibla = useTranslations("qibla");
  const qiblaLabel = useQiblaLabel();
  const calcSource = useCalcSource();
  const [clock] = useClockFormat();

  useEffect(() => {
    const save = () => {
      try {
        const loc = readStoredLocation();
        const urls = shellUrls();
        const timings = [urls.today, urls.tomorrow].flatMap((url) => {
          const data = loc && peekCached<TimingData>(url);
          return data?.prayerTimes ? [{ date: new URL(url, "http://x").searchParams.get("date")!, data }] : [];
        });
        const table = loc ? peekCached<RamadanTimetable>(screenTimetableUrl()) : undefined;
        if (!loc || (!timings.length && !table)) {
          localStorage.removeItem(OFFLINE_SNAPSHOT_KEY);
          return;
        }
        const time = (hhmm: string) => formatClock(hhmm, locale, clock);
        const source = (s: string | null) => (s ? tPrayer("source", { source: s }) : "");
        const qibla = qiblaLabel(qiblaFor(loc.lat, loc.lng).bearing);
        const district = districtById(loc.districtId);
        const next = JSON.stringify({
          lang: locale,
          tz: loc.tz,
          place: district ? districtName(district, locale) : (loc.label ?? ""),
          days: timings.map(({ date, data }) => ({
            date,
            title: longDateOf(new Date(`${date}T12:00:00Z`), "UTC", locale),
            rows: [
              [tPrayer("sehriEnds"), time(data.prayerTimes.sehri)],
              ...PRAYERS.map((p) => [tSalah(p), time(data.prayerTimes[p])]),
              [tPrayer("iftar"), time(data.prayerTimes.iftar)],
              [tQibla("title"), `${qibla.direction} · ${qibla.degrees}`],
            ],
            source: source(calcSource(data.calc, data.source, data.official, data.adjusted)),
          })),
          table: table && {
            title: tTable("title"),
            head: [tTable("rozaShort"), tTable("date"), tTable("sehri"), tTable("iftar")],
            rows: table.days.map((d) => {
              const date = ddmmyyyyToISO(d.gregorianDate);
              return { date, cells: [digits(d.day, locale), formatDayMonth(date, locale), time(d.sehri), time(d.iftar)] };
            }),
            source: tTable("source", { source: calcSource(table.calc, table.source, false, table.adjusted) ?? "" }),
          },
        });
        if (localStorage.getItem(OFFLINE_SNAPSHOT_KEY) !== next) localStorage.setItem(OFFLINE_SNAPSHOT_KEY, next);
      } catch {
        // Storage blocked or full: the offline page then shows only its message.
      }
    };
    save();
    const stop = [subscribeDataCache(save), subscribeStoredLocation(save)];
    return () => stop.forEach((off) => off());
    // The translators change with the locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, clock]);
  return null;
}
