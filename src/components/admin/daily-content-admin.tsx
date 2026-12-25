"use client";

import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { AlertTriangle, Archive, CheckCircle2, ChevronDown, Clock } from "lucide-react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { listDailyContentAction, reviewDailyContentAction, saveDailyContentAction } from "@/actions/daily-content-admin";
import {
  DAILY_TEXT_FIELDS,
  type DailyContentAdminDTO,
  type DailyTextField,
  type ReviewStatus,
} from "@/actions/daily-content-admin-schemas";
import type { AdminAccess } from "@/actions/admin-access";
import { AdminGate } from "@/components/admin/announcements-admin-page";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { featureOn } from "@/config/features";
import { useClockFormat } from "@/hooks/use-clock-format";
import { formatDateTime } from "@/lib/clock-format";
import { dailyContentIssues } from "@/lib/daily-content-validate";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { cn } from "@/lib/utils";

const STATUS = {
  pending: { icon: Clock, variant: "gold" },
  approved: { icon: CheckCircle2, variant: "soft" },
  retired: { icon: Archive, variant: "outline" },
} as const;

const GROUPS: Array<{ key: string; fields: DailyTextField[] }> = [
  { key: "ayah", fields: ["ayahAr", "ayahBn", "ayahEn", "ayahRef"] },
  { key: "hadith", fields: ["hadithAr", "hadithBn", "hadithEn", "hadithRef"] },
  { key: "dua", fields: ["duaAr", "duaBn", "duaEn", "duaContext"] },
  { key: "task", fields: ["dayTaskBn", "dayTaskEn"] },
  { key: "source", fields: ["sourceNote"] },
];

/** Language and typeface of a field: Arabic reads right to left in the app's Arabic faces. */
function textProps(field: DailyTextField) {
  if (field === "ayahAr") return { lang: "ar", dir: "rtl", className: "font-quran text-[24px] leading-[48px]" } as const;
  if (field.endsWith("Ar")) return { lang: "ar", dir: "rtl", className: "font-arabic text-[22px] leading-[44px]" } as const;
  return { lang: field.endsWith("En") ? "en" : field.endsWith("Bn") ? "bn" : undefined, dir: undefined, className: "rp-body" } as const;
}

export function DailyContentAdminPage({ access }: { access: AdminAccess }) {
  return (
    <AdminGate access={access}>
      <AdminTabs current="/admin/daily-content" />
      <DailyContentAdmin />
    </AdminGate>
  );
}

export function DailyContentAdmin() {
  const t = useTranslations("contentReview");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [days, setDays] = useState<DailyContentAdminDTO[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(
    () =>
      listDailyContentAction().then((res) => {
        setError(!res.ok);
        if (res.ok) setDays(res.data);
      }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const count = (status: ReviewStatus) =>
    formatLocalizedNumber(days?.filter((d) => d.reviewStatus === status).length ?? 0, locale);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5" data-testid="daily-content-admin">
      <header className="space-y-2">
        <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>
        <p className="rp-body text-rp-muted">{t("intro")}</p>
        {featureOn("dailyContent") ? null : <p className="rp-small text-rp-muted">{t("featureOff")}</p>}
        {days ? (
          <p className="rp-small font-semibold text-rp-ink" data-testid="review-counts">
            {t("counts", { approved: count("approved"), pending: count("pending"), retired: count("retired") })}
          </p>
        ) : null}
      </header>

      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-rp-md bg-rp-surface p-4">
          <p className="rp-body min-w-0 flex-1 text-rp-ink">{t("loadError")}</p>
          <Button variant="soft" onClick={() => void load()}>
            {tCommon("retry")}
          </Button>
        </div>
      ) : null}

      {days ? (
        <ol className="flex flex-col gap-3">
          {days.map((d) => (
            <DayCard
              key={d.day}
              row={d}
              onChange={(next) => setDays((all) => all?.map((x) => (x.day === next.day ? next : x)) ?? null)}
              onReload={load}
            />
          ))}
        </ol>
      ) : error ? null : (
        <div role="status" aria-label={tCommon("loading")} className="flex flex-col gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-rp-lg" />
          ))}
        </div>
      )}
    </div>
  );
}

function DayCard({
  row,
  onChange,
  onReload,
}: {
  row: DailyContentAdminDTO;
  onChange: (next: DailyContentAdminDTO) => void;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("contentReview");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [clockFormat] = useClockFormat();
  const id = useId();
  const [open, setOpen] = useState(false);
  // Kept here, not in the panel, so closing a day never loses typed text.
  const [draft, setDraft] = useState<DailyContentAdminDTO["texts"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { icon: StatusIcon, variant } = STATUS[row.reviewStatus];
  const issues = dailyContentIssues(draft ?? row.texts);
  const dirty = draft !== null && DAILY_TEXT_FIELDS.some((f) => draft[f].trim() !== row.texts[f].trim());
  const refs = [row.texts.ayahRef, row.texts.hadithRef].filter(Boolean).join(" · ");
  const dayName = t("day", { day: formatLocalizedNumber(row.day, locale) });

  const run = async (call: ReturnType<typeof saveDailyContentAction>, done: string) => {
    setBusy(true);
    setError(null);
    const res = await call;
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onChange(res.data);
    setDraft(null);
    toast.success(done);
  };
  const review = (status: "approved" | "retired") =>
    run(
      reviewDailyContentAction({ day: row.day, updatedAt: row.updatedAt!, status }),
      t(status === "approved" ? "approvedToast" : "retiredToast", { day: dayName }),
    );

  return (
    <li className="rounded-rp-lg bg-rp-surface" data-testid={`day-${row.day}`}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen(!open)}
          className="flex min-h-16 w-full items-center gap-3 rounded-rp-lg px-4 py-3 text-start outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1 space-y-1">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="rp-headline text-rp-ink">{dayName}</span>
              <Badge variant={variant}>
                <StatusIcon aria-hidden />
                {t(`status.${row.reviewStatus}`)}
              </Badge>
              {dirty ? <span className="rp-caption text-rp-gold-text">{t("unsaved")}</span> : null}
            </span>
            <span className="rp-small block break-words text-rp-muted">{refs || t("noTexts")}</span>
          </span>
          <ChevronDown
            size={20}
            aria-hidden
            className={cn("shrink-0 text-rp-muted transition-transform motion-reduce:transition-none", open && "rotate-180")}
          />
        </button>
      </h2>

      <div id={`${id}-panel`} hidden={!open} className="space-y-5 border-t border-rp-rule px-4 py-4">
        {open ? (
          <>
            {row.reviewedBy && row.reviewedAt ? (
              <p className="rp-small break-words text-rp-muted">
                {t(row.reviewStatus === "retired" ? "retiredBy" : "approvedBy", {
                  name: row.reviewedBy,
                  when: formatDateTime(new Date(row.reviewedAt), locale, clockFormat),
                })}
              </p>
            ) : null}

            {draft && row.reviewStatus === "approved" ? <Notice>{t("editWarning")}</Notice> : null}

            {GROUPS.map((group) => (
              <section key={group.key} className="space-y-3" aria-labelledby={`${id}-${group.key}`}>
                <h3 id={`${id}-${group.key}`} className="rp-headline text-rp-ink">
                  {t(`group.${group.key}`)}
                </h3>
                {group.fields.map((field) => {
                  const { className, ...lang } = textProps(field);
                  return draft ? (
                    <div key={field} className="space-y-1.5">
                      <Label htmlFor={`${id}-${field}`}>{t(`field.${field}`)}</Label>
                      <textarea
                        id={`${id}-${field}`}
                        {...lang}
                        rows={field.endsWith("Ref") ? 1 : 2}
                        maxLength={20_000}
                        value={draft[field]}
                        disabled={busy}
                        onChange={(e) => setDraft({ ...draft, [field]: e.target.value })}
                        className={cn(
                          className,
                          "field-sizing-content block w-full rounded-rp-md border border-rp-input bg-rp-surface px-4 py-3 text-rp-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                        )}
                      />
                    </div>
                  ) : (
                    <div key={field}>
                      <p className="rp-caption text-rp-muted">{t(`field.${field}`)}</p>
                      {row.texts[field] ? (
                        <p {...lang} className={cn(className, "whitespace-pre-line break-words text-rp-ink")}>
                          {row.texts[field]}
                        </p>
                      ) : (
                        <p className="rp-body text-rp-muted">{t("empty")}</p>
                      )}
                    </div>
                  );
                })}
              </section>
            ))}

            {issues.length > 0 ? (
              <Notice>
                <p className="font-semibold">{t("issuesTitle")}</p>
                <ul id={`${id}-issues`} className="list-disc space-y-1 ps-5">
                  {issues.map(({ field, code }) => (
                    <li key={`${field}-${code}`}>{t(`issue.${code}`, { field: t(`field.${field}`) })}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}

            {error ? (
              <div role="alert" className="flex flex-wrap items-center gap-3">
                <p className="rp-small min-w-0 flex-1 text-destructive">
                  {t(error === "changed" ? "errorChanged" : error === "not_ready" ? "errorNotReady" : "errorSave")}
                </p>
                {error === "changed" ? (
                  <Button variant="outline" onClick={() => void onReload().then(() => setError(null))}>
                    {t("reload")}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {draft ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy || !dirty}
                  onClick={() =>
                    void run(
                      saveDailyContentAction({ day: row.day, updatedAt: row.updatedAt, texts: draft }),
                      t("savedToast", { day: dayName }),
                    )
                  }
                >
                  {t("save")}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setDraft(null);
                    setError(null);
                  }}
                >
                  {tCommon("cancel")}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="rp-small text-rp-muted">{t("scholarNote")}</p>
                <div className="flex flex-wrap gap-2">
                  {row.reviewStatus === "approved" ? null : (
                    <Button
                      disabled={busy || issues.length > 0 || !row.updatedAt}
                      aria-describedby={issues.length > 0 ? `${id}-issues` : undefined}
                      onClick={() => void review("approved")}
                    >
                      {t("approve")}
                    </Button>
                  )}
                  <Button variant="soft" disabled={busy} onClick={() => setDraft({ ...row.texts })}>
                    {tCommon("edit")}
                  </Button>
                  {row.reviewStatus === "retired" || !row.updatedAt ? null : (
                    <Button variant="outline" disabled={busy} onClick={() => void review("retired")}>
                      {t("retire")}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>
    </li>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="rp-small flex gap-3 rounded-rp-md bg-rp-gold-tint p-3 text-rp-gold-text">
      <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}
