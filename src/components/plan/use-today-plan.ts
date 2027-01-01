import { useCallback, useMemo } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { useRamadanDay } from "@/hooks/use-shell-day";
import { daysBetween } from "@/lib/ramadan-month";
import { noteAmal } from "./amal-history";
import { useItemNotes } from "./plan-item-meta";
import { defaultTitlesByKey } from "./default-titles";
import {
  DAY_DEFAULTS,
  EID_DEFAULTS,
  LEGACY_DEFAULTS,
  NIGHT_DEFAULTS,
  bnOrdinal,
  buildPlanRows,
  isEidKey,
  itemMessageKey,
  matchDefaultKey,
  type PlanRowSource,
  type PlanWindow,
} from "./plan-logic";
import { usePlanItems } from "./use-plan-items";
import { useQuranProgress } from "./use-plan-context";

const DEFAULT_WINDOWS: Record<string, PlanWindow> = Object.fromEntries(
  [...DAY_DEFAULTS, ...LEGACY_DEFAULTS, ...NIGHT_DEFAULTS, ...EID_DEFAULTS].map((d) => [d.key, d.window]),
);

export type TodayPlanRow = PlanRowSource & { title: string };

/**
 * Today's plan (the /plan tasks and goals) with each row's display title and done-for-the-day state. The /plan
 * screen and the Home preview both read it, so they always show the same items and counts.
 */
export function useTodayPlan(todayISO: string, eveningISO: string | null = null) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const plan = usePlanItems();
  const { user } = useAuth();
  const liveIds = useMemo(
    () => (plan.ready ? new Set([...plan.tasks.map((x) => x.id), ...plan.goals.map((x) => x.id)]) : null),
    [plan.ready, plan.tasks, plan.goals],
  );
  const { notes, remember, forget } = useItemNotes(liveIds);
  const quran = useQuranProgress();
  const ramadanDay = useRamadanDay();

  const titleOf = useCallback((key: string) => t(`items.${itemMessageKey(key)}` as "items.sehri"), [t]);
  // Titles in both languages, so an item added before a language switch (or on a device in the other language)
  // is still recognised as its suggestion.
  const titlesByKey = useMemo<Record<string, string[]>>(
    () => defaultTitlesByKey(Object.fromEntries(Object.keys(DEFAULT_WINDOWS).map((k) => [k, titleOf(k)]))),
    [titleOf],
  );

  /** A suggestion's title in the current language, whatever language it was added in; the user's own wording as it is. */
  const displayTitle = (raw: string, key = matchDefaultKey(raw, undefined, titlesByKey)) =>
    key && titlesByKey[key]?.includes(raw.trim()) ? titleOf(key) : raw;

  const para = quran.next;
  const allRows: TodayPlanRow[] = buildPlanRows({
    tasks: plan.tasks,
    goals: plan.goals,
    notes,
    titlesByKey,
    defaultWindows: DEFAULT_WINDOWS,
    todayISO,
    eveningISO,
  }).map((row) => ({
    ...row,
    // The Quran suggestion names the para to read next (from the khatam plan).
    title:
      row.key === "quran" ? t("items.quranPara", { n: locale === "bn" ? bnOrdinal(para) : String(para) }) : displayTitle(row.rawTitle, row.key),
  }));
  // Eid preparation is done once, not daily: its own list, outside the day's amal and counts.
  const eidRows = allRows.filter((r) => isEidKey(r.key));
  const rows = allRows.filter((r) => !isEidKey(r.key));
  const done = rows.filter((r) => r.done).length;

  /** Notes a tick under its day for "My Ramadan" (a night tick can belong to yesterday's evening). */
  const noteTick = (title: string, scopeISO: string, isDone: boolean) =>
    noteAmal({
      clerkId: user?.id ?? null,
      title,
      dateISO: scopeISO,
      day: ramadanDay === null ? null : ramadanDay + daysBetween(todayISO, scopeISO),
      done: isDone,
    });

  /** Ticks or unticks a row for its day (goal records have no date field: the tick day is kept in the item note). */
  const toggleRow = (row: Pick<PlanRowSource, "id" | "kind" | "scopeISO">, next: boolean) => {
    if (!plan.ready || plan.pending.has(row.id)) return;
    const title = rows.find((r) => r.id === row.id)?.rawTitle;
    const noted = () => title && noteTick(title, row.scopeISO, next);
    if (row.kind !== "goal") {
      plan.toggle(row.kind, row.id, next, row.scopeISO, (ok) => {
        if (ok) noted();
      });
      return;
    }
    // Goal ticks keep their day in the item note; a failed save restores the previous day.
    const previous = notes[row.id]?.doneOn;
    remember(row.id, { doneOn: row.scopeISO });
    plan.toggle(row.kind, row.id, next, row.scopeISO, (ok) => {
      if (ok) noted();
      else remember(row.id, { doneOn: previous });
    });
  };

  return { plan, notes, remember, forget, quran, titleOf, titlesByKey, displayTitle, rows, eidRows, done, total: rows.length, toggleRow, noteTick };
}

export type TodayPlanState = ReturnType<typeof useTodayPlan>;
