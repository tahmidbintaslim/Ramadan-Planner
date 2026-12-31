import { useState } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { PEACE_API_URL } from "@/config/peace-api";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { localizeAsciiDigits } from "@/lib/locale-number";
import { lastReadHref } from "@/lib/quran-last-read";
import { shownBengali } from "@/lib/quran-text";
import { ROW } from "./surah-row";

interface PeaceMatch {
  /** "q:<surah>:<ayah>" for an ayah. */
  id: string;
  kind: "quran" | "hadith";
  reference: string;
  referenceBengali?: string;
  arabic: string | null;
  english: string | null;
  bengali: string | null;
}

type State = { status: "idle" } | { status: "loading" } | { status: "error"; kind: "rateLimited" | "network" } | { status: "done"; matches: PeaceMatch[] };

/**
 * Finds stored ayahs by meaning through the Peace AI API, only when asked: the words leave for another service. The app
 * shows what the API returns (no generated or paraphrased religious text), always under the "not a fatwa" notice, and
 * ayahs only: hadith wait for a scholar's review. Remount per query.
 */
export function MeaningSearch({ query }: { query: string }) {
  const t = useTranslations("quranSearch");
  const bn = useLocale().startsWith("bn");
  const [state, setState] = useState<State>({ status: "idle" });

  async function search() {
    setState({ status: "loading" });
    try {
      const res = await fetch(PEACE_API_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, kinds: ["quran"], limit: 6 }),
        // A search takes about 6 s. Browsers without AbortSignal.timeout simply keep waiting.
        signal: AbortSignal.timeout?.(20_000),
      });
      if (!res.ok) return setState({ status: "error", kind: res.status === 429 ? "rateLimited" : "network" });
      const data = (await res.json()) as { matches?: PeaceMatch[] };
      setState({ status: "done", matches: (data.matches ?? []).filter((m) => m.kind === "quran") });
    } catch {
      setState({ status: "error", kind: "network" });
    }
  }

  return (
    <section aria-label={t("byMeaning")} aria-busy={state.status === "loading"} className="space-y-3">
      {state.status !== "done" ? (
        <Button variant="soft" disabled={state.status === "loading"} onClick={() => void search()}>
          {t("byMeaning")}
        </Button>
      ) : null}
      {state.status === "loading" ? (
        <>
          <p className="rp-small text-rp-muted">{t("meaningSearching")}</p>
          <Skeleton className="h-40 w-full rounded-rp-lg" />
        </>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" className="rp-small rounded-rp-md bg-rp-surface p-4 text-rp-ink shadow-rp-soft">
          {t(`meaningError.${state.kind}`)}
        </p>
      ) : null}
      <div role="status" className="space-y-3">
        {state.status === "done" ? (
          state.matches.length === 0 ? (
            <p className="rp-small text-rp-muted">{t("meaningNone")}</p>
          ) : (
            <>
              <h3 className="rp-headline text-rp-ink">{t("meaningTitle")}</h3>
              <p className="rp-small rounded-rp-md bg-rp-gold-tint p-4 text-rp-gold-text">{t("meaningNotice")}</p>
            </>
          )
        ) : null}
      </div>
      {state.status === "done" && state.matches.length > 0 ? (
        <>
          <Card className="gap-0 overflow-hidden py-0">
            <ul className="divide-y divide-rp-rule" data-testid="meaning-results">
              {state.matches.map((m) => {
                const [surah, ayah] = m.id.split(":").slice(1).map(Number);
                const bengali = m.bengali && shownBengali(m.bengali);
                const text = bn ? (bengali ?? m.english) : (m.english ?? bengali);
                return (
                  <li key={m.id}>
                    <Link href={lastReadHref({ surah, ayah })} className={`${ROW} flex-col !items-start !gap-1 !py-3`}>
                      <span className="rp-small font-semibold text-rp-accent">{bn && m.referenceBengali ? localizeAsciiDigits(m.referenceBengali, "bn") : m.reference}</span>
                      {m.arabic ? (
                        <span lang="ar" dir="rtl" className="font-quran block w-full text-[22px] leading-[44px] text-rp-ink">
                          {m.arabic}
                        </span>
                      ) : null}
                      <span lang={text === bengali ? "bn" : "en"} className="rp-reading-small text-rp-ink [overflow-wrap:anywhere]">
                        {text}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
          <p className="rp-caption text-rp-muted">{t("credit")}</p>
        </>
      ) : null}
    </section>
  );
}
