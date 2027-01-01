import { useEffect, useMemo } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useRamadanDay, useRamadanSeason, useStoredRaw } from "@/hooks/use-shell-day";
import { juzStart } from "@/lib/juz";
import { KHATAM_LAST_DAY, KHATAM_EVENT, KHATAM_KEY, khatamPlan, parseKhatam, resetKhatam, toggleJuz } from "@/lib/khatam";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { lastReadHref } from "@/lib/quran-last-read";
import { cn } from "@/lib/utils";
import { claimKhatamDay, syncKhatamLog } from "./khatam-log";

/** The 30 juz as buttons to tick off, with how many to read today to finish by the 29th. */
export function KhatamCard() {
  const t = useTranslations("khatam");
  const locale = useLocale();
  const n = (value: number) => formatLocalizedNumber(value, locale);
  const { isGuest, loading } = useAuth();
  const todayISO = useLocalTodayISO();
  const ramadanDay = useRamadanDay();
  const raw = useStoredRaw(KHATAM_KEY, KHATAM_EVENT);
  const khatam = useMemo(() => parseKhatam(raw), [raw]);
  const plan = khatamPlan(khatam, ramadanDay, todayISO);

  const season = useRamadanSeason();
  const signedIn = !loading && !isGuest;
  // On every change, when the screen opens and when the network is back: a tick made offline is sent later.
  useEffect(() => {
    if (!signedIn || !season) return;
    const sync = () => void syncKhatamLog([season.month, season.previous], todayISO);
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, [signedIn, season, todayISO, raw]);

  const mark = (juz: number) => {
    const dateISO = toggleJuz(juz, todayISO);
    if (signedIn) claimKhatamDay(dateISO);
  };

  const line =
    plan.next === null
      ? t("complete")
      : plan.today === null
        ? t("outside")
        : plan.today === 0
          ? t("todayDone")
          : t(ramadanDay !== null && ramadanDay > KHATAM_LAST_DAY ? "todayLast" : "today", { n: n(plan.today) });

  return (
    <Card data-testid="khatam-card">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className="rp-h2 text-rp-ink">{t("title")}</h2>
          <span className="rp-small shrink-0 tabular-nums text-rp-muted">{t("count", { done: n(plan.done), total: n(30) })}</span>
        </div>
        <Progress value={(plan.done / 30) * 100} aria-label={t("title")} />
        <p role="status" className="rp-small text-rp-ink">{line}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="group" aria-label={t("mark")} className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2">
          {Array.from({ length: 30 }, (_, i) => i + 1).map((juz) => {
            const done = Boolean(khatam[juz]);
            return (
              <button
                key={juz}
                type="button"
                aria-pressed={done}
                aria-label={t("juz", { n: n(juz) })}
                onClick={() => mark(juz)}
                className={cn(
                  "min-h-11 rounded-rp-md border text-[0.9375rem] font-semibold tabular-nums outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring",
                  done ? "border-rp-primary bg-rp-primary text-rp-on-primary" : "border-rp-input bg-rp-accent-tint text-rp-accent",
                  juz === plan.next && "ring-2 ring-inset ring-rp-accent",
                )}
              >
                {n(juz)}
              </button>
            );
          })}
        </div>
        {plan.next !== null ? (
          <Button asChild variant="soft">
            <Link href={lastReadHref(juzStart(plan.next))}>{t("read", { n: n(plan.next) })}</Link>
          </Button>
        ) : (
          <Button variant="soft" onClick={resetKhatam}>
            {t("restart")}
          </Button>
        )}
        <p className="rp-caption rp-measure text-rp-muted">{t(signedIn ? "noteSignedIn" : "note")}</p>
      </CardContent>
    </Card>
  );
}
