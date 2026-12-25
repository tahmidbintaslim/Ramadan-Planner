import { useState } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { ChecklistCards, ChecklistOverline, type ChecklistRowItem } from "@/components/plan/checklist";
import { Link } from "@/components/shared/link";
import { formatDayMonth, type Locale } from "@/components/timetable/timetable-logic";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import type { DayRecord } from "@/lib/day-records";
import { setFast } from "@/lib/fasts";
import { localizeAsciiDigits } from "@/lib/locale-number";
import { DAILY_PRAYERS, quranNoted, type DaySummary } from "./progress-logic";

export interface AmalGroup {
  id: string;
  heading: string;
  rows: ChecklistRowItem[];
}

export interface DaySheetProps {
  /** Null while closed. */
  day: DaySummary | null;
  record: DayRecord;
  amal: readonly AmalGroup[];
  /** An earlier Ramadan is only shown. */
  readOnly: boolean;
  /** The plan's own save (today's amal) failed. */
  planFailed: boolean;
  onClose: () => void;
  onAmal: (row: ChecklistRowItem, done: boolean) => Promise<boolean>;
  onSave: (day: number, patch: Partial<DayRecord>) => Promise<boolean>;
  onRestDay: (dateISO: string, on: boolean) => void;
}

/** One day's detail, where a missed tick can still be filled in. */
export function DaySheet({ day, onClose, ...rest }: DaySheetProps) {
  return (
    <Sheet open={day !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="mx-auto max-h-[90dvh] w-full max-w-2xl gap-0 overflow-y-auto rounded-t-rp-xl border-0 bg-rp-page pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-rp-ink"
      >
        {day ? <DayBody key={day.day} day={day} onClose={onClose} {...rest} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function DayBody({ day, record, amal, readOnly, planFailed, onClose, onAmal, onSave, onRestDay }: DaySheetProps & { day: DaySummary }) {
  const t = useTranslations("progress");
  const tSalah = useTranslations("salah");
  const tQuran = useTranslations("quran");
  const tToday = useTranslations("today");
  const tPlan = useTranslations("plan");
  const locale = useLocale() as Locale;
  const num = (v: string) => localizeAsciiDigits(v, locale);
  // Each save sends a whole list, so the next tick waits for the one before it.
  const [busy, setBusy] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const run = async (save: Promise<boolean>) => {
    setBusy(true);
    setSaveFailed(!(await save));
    setBusy(false);
  };

  const today = day.state === "today";
  const { quran, journal } = record;
  const quranLine = [
    quran.para && `${tQuran("para")} ${num(quran.para)}`,
    quran.surah && `${tQuran("surah")} ${quran.surah}`,
    quran.ayah && `${tQuran("ayah")} ${num(quran.ayah)}`,
    quran.pages && `${tQuran("page")} ${num(quran.pages)}`,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-5 px-4 pt-3">
      <div className="flex items-center justify-between gap-3">
        <SheetTitle className="rp-h2 text-rp-ink">
          {t("dayName", { day: num(String(day.day)), date: formatDayMonth(day.dateISO, locale) })}
        </SheetTitle>
        <Button type="button" variant="quiet" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
      <SheetDescription className="rp-small -mt-4 text-rp-muted">
        {readOnly ? t("dayReadOnly") : today ? t("dayToday") : t("dayPast")}
      </SheetDescription>
      {saveFailed || planFailed ? (
        <p role="alert" className="rp-small rounded-rp-md bg-destructive/10 px-3 py-2 text-destructive">
          {tToday("saveError")}
        </p>
      ) : null}

      {!day.paused || day.fast ? (
        <ChecklistCards
          items={[{ id: "fast", title: t("fastKept"), done: day.fast }]}
          disabled={readOnly}
          onToggle={(_, done) => setFast(day.dateISO, done)}
        />
      ) : null}

      {day.paused ? (
        <p className="rp-small rounded-rp-md bg-rp-surface p-4 text-rp-ink">{t("restDayBody")}</p>
      ) : (
        <section aria-labelledby="day-prayers" className="flex flex-col gap-2">
          <ChecklistOverline id="day-prayers" as="h3">
            {t("kinds.prayers")}
          </ChecklistOverline>
          <ChecklistCards
            labelledBy="day-prayers"
            disabled={readOnly || busy}
            items={DAILY_PRAYERS.map((p) => ({ id: p, title: tSalah(p), done: record.prayers[p] === true }))}
            onToggle={(row, done) => void run(onSave(day.day, { prayers: { ...record.prayers, [row.id]: done } }))}
          />
        </section>
      )}

      {amal.map((group) =>
        group.rows.length > 0 ? (
          <section key={group.id} aria-labelledby={`day-${group.id}`} className="flex flex-col gap-2">
            <ChecklistOverline id={`day-${group.id}`} as="h3">
              {group.heading}
            </ChecklistOverline>
            <ChecklistCards
              labelledBy={`day-${group.id}`}
              disabled={readOnly || busy}
              items={group.rows}
              onToggle={(row, done) => void run(onAmal(row, done))}
            />
          </section>
        ) : null,
      )}

      {quranNoted(quran) ? (
        <section aria-labelledby="day-quran" className="flex flex-col gap-2">
          <ChecklistOverline id="day-quran" as="h3">
            {t("kinds.quran")}
          </ChecklistOverline>
          <p className="rp-row rounded-rp-md bg-rp-surface px-4 py-3 break-words text-rp-ink">{quranLine.join(" · ")}</p>
        </section>
      ) : null}

      {day.journal ? (
        <section aria-labelledby="day-journal" className="flex flex-col gap-2">
          <ChecklistOverline id="day-journal" as="h3">
            {tToday("journal")}
          </ChecklistOverline>
          <div className="rp-body space-y-3 rounded-rp-md bg-rp-surface px-4 py-3 break-words whitespace-pre-line text-rp-ink">
            {journal.reflection.trim() ? <p>{journal.reflection}</p> : null}
            {journal.myDua.trim() ? (
              <p>
                <span className="rp-caption block text-rp-muted">{tToday("myDua")}</span>
                {journal.myDua}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {!readOnly && !today ? (
        <label className="flex min-h-14 items-center justify-between gap-4 rounded-rp-md bg-rp-surface px-4 py-3">
          <span>
            <span className="rp-row block text-rp-ink">{t("restDay")}</span>
            <span className="rp-caption block text-rp-muted">{t("restDayHint")}</span>
          </span>
          <Switch checked={day.paused} onCheckedChange={(on) => onRestDay(day.dateISO, on)} />
        </label>
      ) : null}
      {today ? (
        <Button asChild variant="soft">
          <Link href="/plan">{tPlan("todayAmal")}</Link>
        </Button>
      ) : null}
    </div>
  );
}
