import { useMemo, useState, type ReactNode } from "react";
import { ListChecks } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { BellIcon, ChevronRightIcon, QuranIcon } from "@/components/icons/islamic-icons";
import { LUCIDE_STROKE, type NavIcon } from "@/components/layout/nav-items";
import type { ChecklistRowItem } from "@/components/plan/checklist";
import { NIGHT_DEFAULTS, isNightKey, matchDefaultKey, nightEveningISO, rowInstant } from "@/components/plan/plan-logic";
import { FastsOwed } from "@/components/plan/trackers/fasts-owed";
import { usePlanTimetable, useQuranProgress } from "@/components/plan/use-plan-context";
import { useTodayPlan } from "@/components/plan/use-today-plan";
import { useClockWhen } from "@/components/prayer/use-prayer-phase";
import { Link } from "@/components/shared/link";
import { MoonNotice } from "@/components/shared/moon-notice";
import { digits, formatDayMonth, type Locale } from "@/components/timetable/timetable-logic";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useRamadanSeason, useRamadanStatus, useStoredRaw } from "@/hooks/use-shell-day";
import { EMPTY_DAY, withAmal } from "@/lib/day-records";
import { FASTS_EVENT, FASTS_KEY, parseFasts } from "@/lib/fasts";
import { juzStart } from "@/lib/juz";
import { KHATAM_LAST_DAY, KHATAM_EVENT, KHATAM_KEY, khatamPlan, parseKhatam } from "@/lib/khatam";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, pausedDates, setPausedDate, writePause } from "@/lib/pause";
import { lastReadHref } from "@/lib/quran-last-read";
import { GUEST_HISTORY_DAYS } from "@/lib/local-history";
import { dateOfRoza, daysBetween, recapOpen, type RamadanMonth, type RamadanSeason } from "@/lib/ramadan-month";
import { moonOfMonth, moonToday, type MoonMonth } from "@/lib/moon";
import { cn } from "@/lib/utils";
import { DayGrid } from "./day-grid";
import { DaySheet, type AmalGroup } from "./day-sheet";
import { hasAnything, oddNights, summarize, totalsOf } from "./progress-logic";
import { RecapPanel, Reflection, ShareRecap, StatList, type Stat } from "./recap";
import { quranDatesOf, useMonthRecords } from "./use-month-records";

// The daily checklist of earlier versions saved these keys, not titles.
const OLD_KEYS = ["morningDhikr", "eveningDhikr", "istighfar", "charity", "goodDeeds", "durud"] as const;

/** Fasts, rest days and khatam: kept on the device only, for guests and signed-in users alike. */
function useDeviceMarks(todayISO: string) {
  const fastsRaw = useStoredRaw(FASTS_KEY, FASTS_EVENT);
  const pauseRaw = useStoredRaw(PAUSE_KEY, PAUSE_EVENT);
  const khatamRaw = useStoredRaw(KHATAM_KEY, KHATAM_EVENT);
  return useMemo(() => {
    const khatam = parseKhatam(khatamRaw);
    const pause = parsePause(pauseRaw);
    return {
      khatam,
      pause,
      fasts: new Set(parseFasts(fastsRaw)),
      paused: pausedDates(pause, todayISO),
      juzDates: new Set(Object.values(khatam)),
    };
  }, [fastsRaw, pauseRaw, khatamRaw, todayISO]);
}

/** "আমার রমজান": what the app already records, looked at as one month. Private to the person. */
export function MyRamadanPage() {
  const t = useTranslations("progress");
  const locale = useLocale() as Locale;
  const tMoon = useTranslations("moon");
  const season = useRamadanSeason();
  const moon = useRamadanStatus()?.moon;
  const todayISO = useLocalTodayISO();
  const caption =
    season?.phase === "during" && season.day !== null
      ? t("caption", { day: digits(season.day, locale), date: formatDayMonth(todayISO, locale) })
      : season?.phase === "after"
        ? t("captionAfter", { year: digits(season.month.year, locale) })
        : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4" data-phase={season?.phase}>
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>
        <p className={cn("rp-small text-rp-muted", season?.phase !== "before" && "min-h-[22px]")} data-testid="progress-caption">
          {caption && moon && moonToday(moon, todayISO).expected ? tMoon("expectedDate", { date: caption }) : caption}
        </p>
      </div>
      <MoonNotice moon={moon} todayISO={todayISO} />
      {season === null ? (
        <div role="status" aria-label={t("loading")}>
          <Skeleton className="h-[420px] rounded-rp-lg" />
        </div>
      ) : season.phase === "before" ? (
        <BeforeRamadan season={season} last={season.previous} moon={moon} />
      ) : (
        <MonthView season={season} />
      )}
      {/* Not under the skeleton: the real content is taller and would push it off the screen. */}
      {season ? <p className="rp-caption px-1 text-rp-muted">{t("private")}</p> : null}
    </div>
  );
}

function MonthView({ season, readOnly = false }: { season: RamadanSeason; readOnly?: boolean }) {
  const t = useTranslations("progress");
  const tKhatam = useTranslations("khatam");
  const tPlan = useTranslations("plan");
  const tChecklist = useTranslations("checklist");
  const locale = useLocale() as Locale;
  const n = (v: number) => digits(v, locale);
  const { month } = season;
  const todayISO = useLocalTodayISO();
  const marks = useDeviceMarks(todayISO);
  const { records, failed, retry, save, note } = useMonthRecords(month);
  const [openDay, setOpenDay] = useState<number | null>(null);

  // Tonight's practices belong to last evening until fajr, as on /plan.
  const during = season.phase === "during";
  const { timetable } = usePlanTimetable(during);
  const now = useClockWhen((d) => String(Math.floor(d.getTime() / 600_000)));
  const row = timetable?.days.find((d) => d.day === season.day);
  const instant = (at: "fajr" | "maghrib") => (timetable ? rowInstant(row, at, timetable.timezone) : null);
  const plan = useTodayPlan(todayISO, nightEveningISO(season.day, now, instant("fajr"), instant("maghrib"), todayISO));

  const todayRows = plan.rows.filter((r) => r.scopeISO === todayISO);
  const amalToday = plan.plan.ready ? todayRows.filter((r) => r.done).length : null;
  const days = records ? summarize(month, records, marks, todayISO, amalToday) : null;

  const quranDates = useMemo(() => quranDatesOf(month, records ?? []), [records, month]);
  const { streak } = useQuranProgress(quranDates);

  if (!days || !records) {
    return failed ? (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-rp-lg bg-rp-surface p-5 shadow-rp-soft">
        <p className="rp-row text-rp-ink">{t("loadFailed")}</p>
        <Button type="button" variant="soft" onClick={retry}>
          {t("retry")}
        </Button>
      </div>
    ) : (
      <div role="status" aria-label={t("loading")}>
        <Skeleton className="h-[420px] rounded-rp-lg" />
      </div>
    );
  }
  if (readOnly && !hasAnything(days)) return null;

  // ── Totals ──
  const lastISO = dateOfRoza(month, month.days);
  const juz = Object.values(marks.khatam).filter((date) => date >= month.startISO && date <= lastISO).length;
  const totals = totalsOf(days);
  const stats: Stat[] = [
    { key: "fasts", value: totals.fasts },
    { key: "prayers", value: totals.prayers },
    { key: "amal", value: totals.amal },
    { key: "juz", value: juz },
    { key: "quranDays", value: totals.quranDays },
    { key: "journalDays", value: totals.journalDays },
  ];
  const khatam = khatamPlan(marks.khatam, season.day, todayISO);

  // ── Amal of one day ──
  const isNightAmal = (title: string) => {
    const key = matchDefaultKey(title, undefined, plan.titlesByKey);
    return isNightKey(key) || key === "taraweeh";
  };
  const amalTitles = (day: number): string[] =>
    days[day - 1].state === "today" && plan.plan.ready
      ? todayRows.filter((r) => r.done).map((r) => r.rawTitle)
      : records[day - 1].amal;

  const nameOf = (noted: string) => {
    const old = OLD_KEYS.find((k) => k === noted);
    return old ? tChecklist(old) : plan.displayTitle(noted);
  };

  const amalGroups = (day: number): AmalGroup[] => {
    if (days[day - 1].state === "today") {
      return [{ id: "amal", heading: t("kinds.amal"), rows: todayRows.map((r) => ({ id: r.id, title: r.title, done: r.done })) }];
    }
    const noted = records[day - 1].amal;
    const night = day + 1;
    const nights = night >= 21 && night <= month.days;
    const nightTitles = nights
      ? NIGHT_DEFAULTS.map((d) => noted.find((x) => plan.titlesByKey[d.key]?.includes(x)) ?? plan.titleOf(d.key))
      : [];
    const planned = readOnly ? [] : plan.rows.filter((r) => !isNightKey(r.key)).map((r) => r.rawTitle);
    const rows = (titles: string[]): ChecklistRowItem[] =>
      [...new Set(titles)].map((title) => ({ id: title, title: nameOf(title), done: noted.includes(title) }));
    return [
      { id: "amal", heading: t("kinds.amal"), rows: rows([...planned, ...noted].filter((x) => !nightTitles.includes(x))) },
      { id: "night", heading: t("nightAmal", { n: n(night) }), rows: rows(nightTitles) },
    ];
  };

  const toggleAmal = async (day: number, item: ChecklistRowItem, done: boolean): Promise<boolean> => {
    // An item ticked for that very day in the plan (today, or last night before fajr) is changed there.
    const live = plan.rows.find((r) => r.scopeISO === days[day - 1].dateISO && (r.id === item.id || r.rawTitle === item.id));
    if (live) {
      plan.toggleRow(live, done);
      note(day, { amal: withAmal(records[day - 1].amal, live.rawTitle, done) });
      return true;
    }
    return save(day, { amal: withAmal(records[day - 1].amal, item.id, done) });
  };

  const opened = openDay !== null ? days[openDay - 1] : null;
  const showRecap = recapOpen(season);
  // Kept on roza 29, which every Ramadan has: the 30th can still fall away after this is written.
  const lastJournal = records[28].journal;

  const grid = (
    <Card>
      <CardHeader>
        <h2 className="rp-h2 text-rp-ink">{t("daysTitle")}</h2>
        {readOnly ? null : <p className="rp-small rp-measure text-rp-muted">{t("daysHint")}</p>}
      </CardHeader>
      <CardContent>
        <DayGrid days={days} onOpen={setOpenDay} />
      </CardContent>
    </Card>
  );
  const recap = showRecap ? (
    <>
      <RecapPanel year={month.year} stats={stats} />
      <Reflection
        value={lastJournal.reflection}
        readOnly={readOnly}
        onSave={(reflection) => save(29, { journal: { ...lastJournal, reflection } })}
      />
      <ShareRecap year={month.year} stats={stats} />
    </>
  ) : null;

  return (
    <>
      {during ? null : recap}
      {grid}
      {during ? recap : null}
      {showRecap ? null : (
        <Card>
          <CardHeader>
            <h2 className="rp-h2 text-rp-ink">{t("totalsTitle")}</h2>
          </CardHeader>
          <CardContent>
            {stats.some((s) => s.value > 0) ? (
              <StatList stats={stats.filter((s) => s.value > 0)} />
            ) : (
              <p className="rp-small text-rp-muted">{t("totalsEmpty")}</p>
            )}
          </CardContent>
        </Card>
      )}
      {during ? (
        <Card data-testid="progress-quran">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <h2 className="rp-h2 text-rp-ink">{tKhatam("title")}</h2>
              <span className="rp-small shrink-0 tabular-nums text-rp-muted">{tKhatam("count", { done: n(khatam.done), total: n(30) })}</span>
            </div>
            <Progress value={(khatam.done / 30) * 100} aria-label={tKhatam("title")} />
            <p className="rp-small text-rp-ink">
              {khatam.next === null ? tKhatam("complete") : khatam.today === 0 ? tKhatam("todayDone") : tKhatam((season.day ?? 0) > KHATAM_LAST_DAY ? "todayLast" : "today", { n: n(khatam.today ?? 0) })}
            </p>
            {streak > 0 ? <p className="rp-small text-rp-muted">{t("quranRun", { n: n(streak), count: streak })}</p> : null}
          </CardHeader>
          {khatam.next !== null ? (
            <CardContent>
              <Button asChild variant="soft">
                <Link href={lastReadHref(juzStart(khatam.next))}>{t("readNext", { n: n(khatam.next) })}</Link>
              </Button>
            </CardContent>
          ) : null}
        </Card>
      ) : null}
      {!readOnly ? <OwedCard /> : null}
      {!during || (season.day ?? 0) >= 20 ? (
        <Card>
          <CardHeader>
            <h2 className="rp-h2 text-rp-ink">{t("nightsTitle")}</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul data-testid="odd-nights" className="-mx-2 -mt-3">
              {oddNights(month, todayISO).map((o) => {
                const done = o.begun ? amalTitles(o.eveningDay).filter(isNightAmal) : [];
                return (
                  <li key={o.night} className="border-b border-rp-rule last:border-0">
                    <button
                      type="button"
                      data-night={o.night}
                      disabled={!o.begun}
                      onClick={() => setOpenDay(o.eveningDay)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-rp-sm px-2 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-rp-full text-[14px] leading-none font-semibold",
                          done.length > 0 ? "bg-rp-done text-rp-surface" : "bg-rp-accent-tint text-rp-accent",
                        )}
                      >
                        {n(o.night)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="rp-row block text-rp-ink">{tPlan("nightLabel", { n: n(o.night) })}</span>
                        <span className="rp-caption block text-rp-muted">{t("nightEvening", { date: formatDayMonth(o.eveningISO, locale) })}</span>
                        <span className={cn("rp-small block break-words", done.length > 0 ? "text-rp-ink" : "text-rp-muted")}>
                          {!o.begun ? t("upcoming") : done.length > 0 ? done.map(nameOf).join(" · ") : t("nothingNoted")}
                        </span>
                      </span>
                      {o.begun ? <ChevronRightIcon size={20} className="shrink-0 text-rp-muted" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            {during ? (
              <Button asChild variant="soft" className="h-auto min-h-11 max-w-full py-2 whitespace-normal">
                <Link href="/plan">{t("openNights")}</Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
      <DaySheet
        day={opened}
        record={openDay !== null ? records[openDay - 1] : EMPTY_DAY}
        amal={openDay !== null ? amalGroups(openDay) : []}
        readOnly={readOnly}
        planFailed={Boolean(plan.plan.error)}
        onClose={() => setOpenDay(null)}
        onAmal={(item, done) => toggleAmal(openDay!, item, done)}
        onSave={save}
        onRestDay={(dateISO, on) => writePause(setPausedDate(marks.pause, dateISO, on, todayISO))}
      />
    </>
  );
}

function OwedCard() {
  return (
    <Card>
      <CardContent>
        <FastsOwed />
      </CardContent>
    </Card>
  );
}

function PrepLink({ href, icon: Icon, title, children }: { href: string; icon: NavIcon; title: string; children: ReactNode }) {
  return (
    <li className="border-b border-rp-rule last:border-0">
      <Link
        href={href}
        className="flex min-h-16 items-center gap-4 px-5 py-3 outline-none hover:bg-rp-accent-tint/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus"
      >
        <Icon size={24} strokeWidth={LUCIDE_STROKE} className="shrink-0 text-rp-icon" />
        <span className="min-w-0 flex-1">
          <span className="rp-row block font-semibold text-rp-ink">{title}</span>
          <span className="rp-small block text-rp-muted">{children}</span>
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-rp-muted" />
      </Link>
    </li>
  );
}

function BeforeRamadan({ season, last, moon }: { season: RamadanSeason; last: RamadanMonth; moon: MoonMonth | undefined }) {
  const t = useTranslations("progress");
  const locale = useLocale() as Locale;
  const n = (v: number) => digits(v, locale);
  const todayISO = useLocalTodayISO();
  const { total } = useTodayPlan(todayISO);
  const { khatam } = useDeviceMarks(todayISO);
  // What the khatam card will ask for on the first day.
  const first = khatamPlan(khatam, 1, season.month.startISO);
  // No countdown in the last days while the day itself waits for the moon.
  const left = moon && moonToday(moon, todayISO).wait ? 0 : (season.daysLeft ?? 0);

  return (
    <>
      <section className="rounded-rp-lg bg-rp-surface p-6 shadow-rp-soft" data-testid="days-left">
        <h2 className="rp-h1 text-rp-ink">{left > 0 ? t("startsIn", { n: n(left), count: left }) : t("startsToday")}</h2>
        <p className="rp-small mt-2 text-rp-muted">{t(moonOfMonth(moon, season.month.startISO)?.startConfirmed ? "startDateConfirmed" : "startDate", { date: formatDayMonth(season.month.startISO, locale) })}</p>
        <p className="rp-row mt-4 text-rp-ink">{t("beforeBody")}</p>
      </section>
      <section aria-labelledby="prep" className="flex flex-col gap-3">
        <h2 id="prep" className="rp-h2 text-rp-ink">
          {t("prepTitle")}
        </h2>
        <ul className="overflow-hidden rounded-rp-lg bg-rp-surface shadow-rp-soft">
          <PrepLink href="/plan" icon={ListChecks} title={t("prepPlan")}>
            {total > 0 ? t("prepPlanReady", { n: n(total) }) : t("prepPlanEmpty")}
          </PrepLink>
          <PrepLink href="/plan#khatam" icon={QuranIcon} title={t("prepKhatam")}>
            {first.next === null ? t("prepKhatamDone") : t("prepKhatamStart", { n: n(first.today ?? 0) })}
          </PrepLink>
          <PrepLink href="/reminders" icon={BellIcon} title={t("prepReminders")}>
            {t("prepRemindersBody")}
          </PrepLink>
        </ul>
      </section>
      <OwedCard />
      <LastRamadan month={last} />
    </>
  );
}

/** Last year's Ramadan, folded away, when anything of it is still kept. */
function LastRamadan({ month }: { month: RamadanMonth }) {
  const t = useTranslations("progress");
  const locale = useLocale() as Locale;
  const todayISO = useLocalTodayISO();
  const marks = useDeviceMarks(todayISO);
  const { records, isGuest } = useMonthRecords(month);
  const season = useMemo<RamadanSeason>(() => ({ phase: "after", month, day: null, daysLeft: null }), [month]);
  // A device drops old days, so a guest's totals would be too low once the first ones are gone.
  if (isGuest && daysBetween(month.startISO, todayISO) >= GUEST_HISTORY_DAYS) return null;
  if (!records || !hasAnything(summarize(month, records, marks, todayISO))) return null;
  return (
    <details className="group" data-testid="last-ramadan">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-rp-lg bg-rp-surface px-5 py-4 shadow-rp-soft outline-none focus-visible:ring-[3px] focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span role="heading" aria-level={2} className="rp-h2 text-rp-ink">
          {t("lastTitle", { year: digits(month.year, locale) })}
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-rp-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <MonthView season={season} readOnly />
      </div>
    </details>
  );
}
