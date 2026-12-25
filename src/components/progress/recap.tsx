import { useEffect, useId, useRef, useState } from "react";
import { ImageDown } from "lucide-react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { GirihPattern } from "@/components/design/girih-pattern";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { JOURNAL_MAX } from "@/lib/planner-limits";
import { recapCardFile, shareFile } from "@/lib/share-card";
import { cn } from "@/lib/utils";
import type { Totals } from "./progress-logic";

export type StatKey = keyof Totals | "juz";
export interface Stat {
  key: StatKey;
  value: number;
}

/** The totals as large numbers with their names. */
export function StatList({ stats, onLive = false }: { stats: readonly Stat[]; onLive?: boolean }) {
  const t = useTranslations("progress");
  const locale = useLocale();
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3" data-testid="stats">
      {stats.map((s) => (
        <div key={s.key} data-stat={s.key} className="flex flex-col-reverse justify-end">
          <dt className={cn("rp-small", onLive ? "text-white" : "text-rp-muted")}>{t(`stats.${s.key}`)}</dt>
          <dd className="text-[34px] leading-[44px] font-semibold tabular-nums">{formatLocalizedNumber(s.value, locale)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The month looked back on: only what was noted, no share of a possible total. */
export function RecapPanel({ year, stats }: { year: number; stats: readonly Stat[] }) {
  const t = useTranslations("progress");
  const locale = useLocale();
  const noted = stats.filter((s) => s.value > 0);
  return (
    <section
      aria-labelledby={`recap-${year}`}
      data-testid="recap"
      className="relative isolate flex flex-col gap-5 overflow-hidden rounded-rp-lg p-6 text-white"
      style={{ backgroundImage: "linear-gradient(90deg, var(--rp-teal-800), var(--rp-teal-600))" }}
    >
      <GirihPattern opacity={0.07} className="-z-10 text-white" />
      <div className="space-y-1">
        <h2 id={`recap-${year}`} className="rp-h2">
          {t("recapTitle", { year: formatLocalizedNumber(year, locale) })}
        </h2>
        <p className="rp-small">{noted.length > 0 ? t("recapBody") : t("recapEmpty")}</p>
      </div>
      {noted.length > 0 ? <StatList stats={noted} onLive /> : null}
    </section>
  );
}

const SAVE_AFTER_MS = 700;

/** The person's own words about the month. It is the diary entry of the last roza, so it lives where the diary does. */
export function Reflection({
  value,
  readOnly,
  onSave,
}: {
  value: string;
  readOnly: boolean;
  onSave: (text: string) => Promise<boolean>;
}) {
  const t = useTranslations("progress");
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");
  const text = draft ?? value;

  // The last typed text not yet saved, and how to save it: also written on blur and when leaving the page.
  const unsaved = useRef<string | null>(null);
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);
  const flush = async () => {
    const next = unsaved.current;
    if (next === null) return;
    unsaved.current = null;
    const ok = await saveRef.current(next);
    if (!ok && unsaved.current === null) unsaved.current = next; // retried on the next edit or blur
    setState(ok ? "saved" : "failed");
  };
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => void flushRef.current(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [draft]);
  useEffect(() => () => void flushRef.current(), []);

  if (readOnly && !value.trim()) return null;
  return (
    <Card>
      <CardHeader>
        <h2 className="rp-h2 text-rp-ink">
          <Label htmlFor={id} className="rp-h2">
            {t("reflectionTitle")}
          </Label>
        </h2>
        <p className="rp-small text-rp-muted">{t("reflectionHint")}</p>
      </CardHeader>
      <CardContent className="space-y-2">
        <textarea
          id={id}
          rows={5}
          maxLength={JOURNAL_MAX}
          readOnly={readOnly}
          value={text}
          placeholder={t("reflectionPlaceholder")}
          onChange={(e) => {
            unsaved.current = e.target.value;
            setState("idle");
            setDraft(e.target.value);
          }}
          onBlur={() => void flush()}
          className="rp-body flex min-h-32 w-full resize-y rounded-rp-md border border-rp-input bg-rp-surface px-4 py-3 text-rp-ink placeholder:text-rp-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        />
        <p role="status" className={cn("rp-caption min-h-5", state === "failed" ? "text-destructive" : "text-rp-muted")}>
          {state === "saved" ? t("saved") : state === "failed" ? t("notSaved") : ""}
        </p>
      </CardContent>
    </Card>
  );
}

/** The picture to share: nothing is on it until the person picks a total, and it is drawn on the device. */
export function ShareRecap({ year, stats }: { year: number; stats: readonly Stat[] }) {
  const t = useTranslations("progress");
  const tShare = useTranslations("shareCard");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const n = (v: number) => formatLocalizedNumber(v, locale);
  const [chosen, setChosen] = useState<ReadonlySet<StatKey>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const noted = stats.filter((s) => s.value > 0);
  const picked = noted.filter((s) => chosen.has(s.key));
  if (noted.length === 0) return null;

  async function share() {
    setBusy(true);
    const title = t("shareTitle", { year: n(year) });
    try {
      const file = await recapCardFile({
        title,
        stats: picked.map((s) => ({ label: t(`stats.${s.key}`), value: n(s.value) })),
        appName: tCommon("appName"),
        link: window.location.host,
      });
      if ((await shareFile(file, title)) === "saved") toast.success(tShare("saved"));
    } catch {
      toast.error(tShare("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <h2 id="share-recap" className="rp-h2 text-rp-ink">
          {t("shareHeading")}
        </h2>
        <p className="rp-small text-rp-muted">{t("shareHint")}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="group" aria-labelledby="share-recap" className="flex flex-wrap gap-2">
          {noted.map((s) => (
            <Chip
              key={s.key}
              selected={chosen.has(s.key)}
              onClick={() =>
                setChosen((prev) => {
                  const next = new Set(prev);
                  if (!next.delete(s.key)) next.add(s.key);
                  return next;
                })
              }
            >
              {t(`stats.${s.key}`)}
            </Chip>
          ))}
        </div>
        <Button variant="soft" disabled={picked.length === 0 || busy} onClick={() => void share()} data-testid="share-recap">
          <ImageDown aria-hidden="true" />
          {t("shareButton")}
        </Button>
      </CardContent>
    </Card>
  );
}
