import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { isHiddenPath } from "@/config/features";
import { formatLocalizedNumber } from "@/lib/locale-number";
import type { SurahInfo } from "@/lib/quran";
import { savedSearchIndex } from "@/lib/quran-offline";
import { lastReadHref } from "@/lib/quran-last-read";
import { highlight, matchesText, searchAyahs, type QuranSearchResults } from "@/lib/quran-search";
import { ROW, surahName } from "./surah-row";

type Found = QuranSearchResults & { onDevice: boolean };
type State = { status: "loading" } | { status: "error" } | ({ status: "done"; loadingMore?: boolean } & Found);

/** The server searches the whole Quran; without it, the surahs saved on this device are searched. */
async function findAyahs(query: string, offset: number, signal?: AbortSignal): Promise<Found> {
  try {
    const params = new URLSearchParams({ q: query, ...(offset ? { offset: String(offset) } : {}) });
    const response = await fetch(`/api/quran?${params}`, { signal });
    if (!response.ok) throw new Error(`search: ${response.status}`);
    return { ...((await response.json()) as QuranSearchResults), onDevice: false };
  } catch (error) {
    if (signal?.aborted) throw error;
    const index = await savedSearchIndex();
    if (index.length === 0) throw error;
    return { ...searchAyahs(index, query, offset), onDevice: true };
  }
}

/** Ayahs whose translation has the words of `query`, each with its reference and a link to it. Remount per query. */
export function AyahSearchResults({ query, surahs }: { query: string; surahs: SurahInfo[] }) {
  const t = useTranslations("quranSearch");
  const locale = useLocale();
  const bn = locale.startsWith("bn");
  const n = (value: number) => formatLocalizedNumber(value, locale);
  const [state, setState] = useState<State>({ status: "loading" });
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    findAyahs(query, 0, controller.signal).then(
      (found) => !controller.signal.aborted && setState({ status: "done", ...found }),
      () => !controller.signal.aborted && setState({ status: "error" }),
    );
    return () => controller.abort();
  }, [query]);

  async function showMore() {
    if (state.status !== "done") return;
    const shown = state.results.length;
    setState({ ...state, loadingMore: true });
    try {
      const next = await findAyahs(query, shown);
      setState({ status: "done", ...next, results: [...state.results, ...next.results] });
      // The button moves away: keyboard focus goes on to the first new result.
      requestAnimationFrame(() => list.current?.querySelectorAll("a")[shown]?.focus());
    } catch {
      setState({ ...state, loadingMore: false });
    }
  }

  return (
    <section aria-labelledby="ayah-results" aria-busy={state.status === "loading"} className="space-y-3">
      <h2 id="ayah-results" className="rp-h2 text-rp-ink">
        {t("ayahs")}
      </h2>
      <p role="status" className="rp-small text-rp-muted">
        {state.status === "loading"
          ? t("searching")
          : state.status === "error"
            ? t("error")
            : state.total === 0
              ? t("none", { query })
              : t(state.onDevice ? "foundOnDevice" : "found", { count: n(state.total) })}
      </p>

      {state.status === "loading" ? (
        <Card aria-hidden="true" className="gap-0 divide-y divide-rp-rule py-0">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2 p-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </Card>
      ) : null}

      {state.status === "done" && state.results.length > 0 ? (
        <>
          <Card className="gap-0 overflow-hidden py-0">
            <ul ref={list} className="divide-y divide-rp-rule" data-testid="ayah-results">
              {state.results.map((r) => {
                const [first, second] = bn ? (["bengali", "english"] as const) : (["english", "bengali"] as const);
                const key = matchesText(r[first], query) ? first : second;
                const surah = surahs.find((s) => s.surahNo === r.surah);
                return (
                  <li key={`${r.surah}:${r.ayah}`}>
                    <Link href={lastReadHref(r)} className={`${ROW} flex-col !items-start !gap-1 !py-3`}>
                      <span className="rp-small font-semibold text-rp-accent">
                        {surahName(surah, locale)} {n(r.surah)}:{n(r.ayah)}
                      </span>
                      <span lang={key === "bengali" ? "bn" : "en"} className="rp-reading-small text-rp-ink [overflow-wrap:anywhere]">
                        {highlight(r[key], query).map((part, i) =>
                          part.hit ? (
                            <mark key={i} className="rounded-[4px] bg-rp-gold-tint font-semibold text-rp-gold-text">
                              {part.text}
                            </mark>
                          ) : (
                            part.text
                          ),
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
          {state.results.length < state.total ? (
            <Button variant="outline" className="w-full" disabled={state.loadingMore} onClick={() => void showMore()}>
              {t("more")}
            </Button>
          ) : null}
          <p className="rp-caption text-rp-muted">{t("credit")}</p>
        </>
      ) : null}

      {state.status === "done" && state.total === 0 && !isHiddenPath("/ask") ? (
        <Button asChild variant="soft">
          <Link href="/ask">{t("byMeaning")}</Link>
        </Button>
      ) : null}
    </section>
  );
}
