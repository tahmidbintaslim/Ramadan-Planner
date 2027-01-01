import { useId, useState, type ReactNode } from "react";
import { Bell, ChevronDown, ChevronRight, CloudSun, Moon, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react";
import { ReportTimeLink } from "./report-time-link";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { SectionHeader } from "@/components/design/section-header";
import { Link } from "@/components/shared/link";
import { Badge } from "@/components/ui/badge";
import { LUCIDE_STROKE, TIMETABLE_HREF } from "@/components/layout/nav-items";
import type { PhaseTimings } from "@/lib/prayer-phase";
import { cn } from "@/lib/utils";
import { useClockFormat } from "@/hooks/use-clock-format";
import { FIVE_PRAYERS, formatPrayerClock, prayerClockParts, useNowTick, type FivePrayer } from "./use-prayer-phase";

export const REMINDERS_HREF = "/reminders";

/** The time of day, not a tick box: a circle here read as "tap when prayed". */
const ICONS: Record<FivePrayer, LucideIcon> = { fajr: Sunrise, dhuhr: Sun, asr: CloudSun, maghrib: Sunset, isha: Moon };

export type PrayerRowState = "past" | "next" | "upcoming";

/** Row state for each of today's five prayers: the first one still ahead is "next". */
export function prayerRowStates(
  now: Date,
  timings: Pick<PhaseTimings, FivePrayer>,
): Record<FivePrayer, PrayerRowState> {
  const n = now.getTime();
  let nextFound = false;
  const out = {} as Record<FivePrayer, PrayerRowState>;
  for (const key of FIVE_PRAYERS) {
    if (timings[key].getTime() <= n) {
      out[key] = "past";
    } else if (!nextFound) {
      out[key] = "next";
      nextFound = true;
    } else {
      out[key] = "upcoming";
    }
  }
  return out;
}

export interface PrayerListProps {
  timings: Pick<PhaseTimings, FivePrayer>;
  timeZone: string;
  /** Which prayers have an enabled reminder (bell filled state). */
  reminders?: Partial<Record<FivePrayer, boolean>>;
  /**
   * Toggle a prayer's reminder. When omitted the bell is a link to /reminders (reminders are
   * rule-based there: offset + channels, guest local storage or server), so nothing is toggled here.
   */
  onToggleReminder?: (prayer: FivePrayer, enabled: boolean) => void;
  /** Hide the bells (the landing page, which has no reminders). */
  hideReminders?: boolean;
  /** The source line under the list ("উৎস: AlAdhan · করাচি · হানাফি আসর"). */
  source?: string;
  /** A line under the list about the reminders that are on. */
  note?: ReactNode;
  /** Hide the section header (the landing page's card stack has none). */
  hideHeader?: boolean;
  /** Below the two-column width, one short row of names and times; its reminders button opens the full list. */
  compact?: boolean;
  /** Freeze the clock (tests, previews). */
  now?: Date;
  /** Server render time for hydration-safe first render (see PrayerHero). */
  initialNow?: Date;
  className?: string;
}

/**
 * Today's prayers (v4): an inset-grouped list, radius 16, rows 48 on compact and 56 from medium (all five clear the
 * tab bar at 390×844). Leading 24 time-of-day icon in the 16 inset (past: a plain muted row, no tick, since a prayer time
 * passing does not mean it was prayed; next: tonal row + teal chip), the name grows, the time hugs the trailing edge with tabular figures, and each
 * separator starts where the text starts (x = 56). A trailing 44 bell keeps the per-prayer reminder toggle.
 */
export function PrayerList({
  timings,
  timeZone,
  reminders,
  onToggleReminder,
  hideReminders = false,
  source,
  note,
  hideHeader = false,
  compact = false,
  now: nowOverride,
  initialNow,
  className,
}: PrayerListProps) {
  const t = useTranslations("prayer");
  const tSalah = useTranslations("salah");
  const locale = useLocale();
  const [clockFormat] = useClockFormat();
  const now = useNowTick(nowOverride, initialNow);
  const states = prayerRowStates(now, timings);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const short = compact && !open;
  const seeAll = <Link href={TIMETABLE_HREF}>{t("seeAll")}<ChevronRight size={18} strokeWidth={LUCIDE_STROKE} aria-hidden /></Link>;

  return (
    <section aria-label={hideHeader ? t("todayPrayers") : undefined} className={cn("flex flex-col gap-2", className)}>
      {hideHeader ? null : (
        <SectionHeader
          title={t("todayPrayers")}
          action={
            compact ? (
              <>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={listId}
                  onClick={() => setOpen((o) => !o)}
                  className="-my-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-rp-sm outline-none focus-visible:ring-2 focus-visible:ring-rp-focus min-[1000px]:hidden"
                >
                  <Bell size={16} strokeWidth={LUCIDE_STROKE} aria-hidden />
                  {t("reminders")}
                  <ChevronDown size={18} strokeWidth={LUCIDE_STROKE} aria-hidden className={cn("transition-transform motion-reduce:transition-none", open && "rotate-180")} />
                </button>
                <span className="hidden min-[1000px]:inline">{seeAll}</span>
              </>
            ) : (
              seeAll
            )
          }
        />
      )}
      <ul
        id={listId}
        data-compact={short || undefined}
        className={cn(
          "flex flex-col overflow-hidden rounded-rp-md bg-rp-surface",
          // rem columns: five across at the normal text size, fewer with very large text.
          short && "max-[999px]:grid max-[999px]:grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] max-[999px]:p-1.5",
        )}
      >
        {FIVE_PRAYERS.map((key) => {
          const state = states[key];
          const Icon = ICONS[key];
          const name = tSalah(key);
          const enabled = Boolean(reminders?.[key]);
          const bellClass = cn(
            "-mr-3 flex size-11 shrink-0 items-center justify-center rounded-rp-full transition-colors hover:bg-rp-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
            enabled ? "text-rp-accent" : "text-rp-muted",
            short && "max-[999px]:hidden",
          );
          return (
            <li
              key={key}
              data-prayer={key}
              data-state={state}
              aria-current={state === "next" ? "time" : undefined}
              className={cn(
                "relative flex min-h-12 items-center px-4 py-0.5 text-rp-ink medium:min-h-14",
                "after:absolute after:right-0 after:bottom-0 after:left-14 after:h-px after:bg-rp-rule last:after:hidden",
                state === "next" && "bg-rp-accent-tint",
                short
                  ? "max-[999px]:min-h-0 max-[999px]:flex-col max-[999px]:justify-center min-[1000px]:gap-4 max-[999px]:rounded-rp-sm max-[999px]:px-0 max-[999px]:py-2 max-[999px]:after:hidden"
                  : "gap-3 min-[380px]:gap-4",
              )}
            >
              <Icon
                size={24}
                strokeWidth={LUCIDE_STROKE}
                aria-hidden
                className={cn("shrink-0", state === "next" ? "text-rp-icon" : "text-rp-muted", short && "max-[999px]:hidden")}
              />
              {/* The badge drops under the name when a large text size leaves no room beside it. */}
              <span className={cn("flex min-w-min flex-1 flex-wrap items-center justify-between gap-x-4", short && "max-[999px]:flex-none max-[999px]:text-[0.8125rem]/5")}>
                <span
                  className={cn(short ? "max-[999px]:font-medium min-[1000px]:rp-row" : "rp-row", state === "next" && "font-semibold!", state === "past" && "text-rp-muted")}
                >
                  {name}
                </span>
                {/* Below 380 px the tinted, bold row (and aria-current) mark it without the badge. */}
                {state === "next" ? <Badge className={short ? "hidden min-[1000px]:inline-flex" : "hidden min-[380px]:inline-flex"}>{t("next")}</Badge> : null}
              </span>
              <span
                className={cn("rp-headline text-right tabular-nums", state === "past" && "text-rp-muted")}
                suppressHydrationWarning
              >
                {short ? (
                  <>
                    {/* The prayer's name already says the part of the day. */}
                    <span className="min-[1000px]:hidden">{prayerClockParts(timings[key], timeZone, locale, clockFormat).time}</span>
                    <span className="max-[999px]:hidden">{formatPrayerClock(timings[key], timeZone, locale, clockFormat)}</span>
                  </>
                ) : (
                  formatPrayerClock(timings[key], timeZone, locale, clockFormat)
                )}
              </span>
              {hideReminders ? null : onToggleReminder ? (
                <button
                  type="button"
                  aria-pressed={enabled}
                  aria-label={t("reminderToggle", { name })}
                  onClick={() => onToggleReminder(key, !enabled)}
                  className={bellClass}
                >
                  <Bell size={20} strokeWidth={LUCIDE_STROKE} aria-hidden fill={enabled ? "currentColor" : "none"} />
                </button>
              ) : (
                <Link href={REMINDERS_HREF} aria-label={t("reminderManage", { name })} className={bellClass}>
                  <Bell size={20} strokeWidth={LUCIDE_STROKE} aria-hidden />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {note}
      {source ? (
        <p data-testid="hero-source" className="rp-caption rp-measure text-rp-muted">
          {source} · <ReportTimeLink source={source} />
        </p>
      ) : null}
    </section>
  );
}
