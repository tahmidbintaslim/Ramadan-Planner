import { Pause } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatDayMonth, type Locale } from "@/components/timetable/timetable-logic";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { cn } from "@/lib/utils";
import { DAY_KINDS, has, type DaySummary } from "./progress-logic";

/** A filled mark for a kind that was noted, an outlined one for a kind that was not: told apart without colour. */
export function Mark({ on, className }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-[7px] shrink-0 rounded-full border", on ? "border-rp-done bg-rp-done" : "border-rp-input", className)}
    />
  );
}

/** The month, one cell per roza. Each cell carries five marks (prayers, fast, Quran, amal, diary) and opens its day. */
export function DayGrid({ days, onOpen }: { days: readonly DaySummary[]; onOpen: (day: number) => void }) {
  const t = useTranslations("progress");
  const locale = useLocale() as Locale;
  const n = (v: number) => formatLocalizedNumber(v, locale);

  const spoken = (d: DaySummary): string => {
    const name = t("dayName", { day: n(d.day), date: formatDayMonth(d.dateISO, locale) });
    if (d.state === "upcoming") return `${name}: ${t("upcoming")}`;
    const parts = [
      d.paused ? t("restDay") : null,
      d.prayers > 0 ? t("saidPrayers", { n: n(d.prayers) }) : null,
      d.fast ? t("fastKept") : null,
      d.quran ? t("kinds.quran") : null,
      d.amal > 0 ? t("saidAmal", { n: n(d.amal) }) : null,
      d.journal ? t("kinds.journal") : null,
    ].filter(Boolean);
    return `${name}: ${parts.length > 0 ? parts.join(", ") : t("nothingNoted")}`;
  };

  return (
    <div className="space-y-3">
      {/* Five (wide screens: ten) to a row, fewer when large text leaves less than 44 px for each. */}
      <ol
        className="grid grid-cols-[repeat(auto-fill,minmax(max(44px,calc((100%-25px)/5)),1fr))] gap-1.5 regular:grid-cols-[repeat(auto-fill,minmax(max(44px,calc((100%-55px)/10)),1fr))]"
        data-testid="day-grid">
        {days.map((d) => {
          const today = d.state === "today";
          const upcoming = d.state === "upcoming";
          return (
            <li key={d.day}>
              <button
                type="button"
                data-day={d.day}
                data-paused={d.paused || undefined}
                aria-label={spoken(d)}
                aria-current={today ? "date" : undefined}
                disabled={upcoming}
                onClick={() => onOpen(d.day)}
                className={cn(
                  "flex min-h-14 w-full flex-col items-center justify-center gap-1.5 rounded-rp-input outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring",
                  upcoming ? "text-rp-muted" : "bg-rp-page text-rp-ink hover:bg-rp-accent-tint",
                  today && "ring-2 ring-inset ring-rp-accent",
                )}
              >
                <span className={cn("rp-row leading-none tabular-nums", !upcoming && "font-semibold")}>{n(d.day)}</span>
                <span className="flex h-3.5 items-center gap-[2px]">
                  {upcoming ? null : d.paused ? (
                    <Pause aria-hidden="true" className="size-3.5 text-rp-muted" />
                  ) : (
                    DAY_KINDS.map((k) => <Mark key={k} on={has(d, k)} />)
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="rp-caption space-y-1 text-rp-muted">
        <p className="rp-measure">{t("legendOrder")}</p>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <Mark on /> {t("legendOn")}
          </span>
          <span className="flex items-center gap-1.5">
            <Mark on={false} /> {t("legendOff")}
          </span>
          <span className="flex items-center gap-1.5">
            <Pause aria-hidden="true" className="size-3.5" /> {t("restDay")}
          </span>
        </p>
      </div>
    </div>
  );
}
