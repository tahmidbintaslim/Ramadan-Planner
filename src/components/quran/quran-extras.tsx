// The reader's extras: tafsir of one ayah, pronunciation and word-by-word meaning (docs/quran-extras.md).
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLocalizedNumber } from "@/lib/locale-number";
import type { AyahTafsir, AyahWord } from "@/lib/quran-extras";

/** The answer of /api/quran?`query`; null while loading or when `query` is null. */
export function useQuranExtra<T>(query: string | null): { data: T | null; failed: boolean } {
  const [state, setState] = useState<{ query: string; data: T | null } | null>(null);
  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    fetch(`/api/quran?${query}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<T>) : null))
      .catch(() => null)
      .then((data) => {
        if (!controller.signal.aborted) setState({ query, data });
      });
    return () => controller.abort();
  }, [query]);
  const current = state?.query === query ? state : null;
  return { data: current?.data ?? null, failed: current !== null && current.data === null };
}

/** The publisher's text; its only markup is `<b>`. */
function Bold({ text }: { text: string }) {
  // Whole pairs only: a tag without its other half is dropped, never bold to the end of the text.
  return text.split(/<b>((?:(?!<b>)[^])*?)<\/b>/).map((part, i) => {
    const plain = part.replace(/<\/?b>/g, "");
    return i % 2 ? <b key={i}>{plain}</b> : plain;
  });
}

export function TafsirSheet({ surah, ayah, onClose }: { surah: number; ayah: number | null; onClose: () => void }) {
  const t = useTranslations("quranReader");
  const locale = useLocale();
  const { data, failed } = useQuranExtra<AyahTafsir>(ayah === null ? null : `surah=${surah}&extra=tafsir&ayah=${ayah}`);
  return (
    <Sheet open={ayah !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-t-rp-xl border-0 bg-rp-page">
        <SheetHeader>
          <SheetTitle className="rp-h2 text-rp-ink">{t("tafsirOf", { n: formatLocalizedNumber(ayah ?? 0, locale) })}</SheetTitle>
          <SheetDescription className={locale.startsWith("bn") ? "sr-only" : undefined}>{t("tafsirLanguage")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {failed ? <p role="alert" className="rp-row text-rp-ink">{t("extraError")}</p> : null}
          {!data && !failed ? <Skeleton className="h-40 rounded-rp-lg" /> : null}
          {data ? (
            <section className="space-y-2">
              <h3 className="rp-row font-semibold text-rp-ink">{t("tafsirShort")}</h3>
              {data.short ? (
                <>
                  <p lang="bn" className="rp-reading whitespace-pre-line text-rp-ink [overflow-wrap:anywhere]">{data.short}</p>
                  <p className="rp-small text-rp-muted">{t("tafsirShortCredit")}</p>
                </>
              ) : (
                <p className="rp-row text-rp-muted">{t("tafsirDamaged")}</p>
              )}
            </section>
          ) : null}
          {data?.notes ? (
            <section className="space-y-2">
              <h3 className="rp-row font-semibold text-rp-ink">{t("tafsirNotes")}</h3>
              <p lang="bn" className="rp-reading whitespace-pre-line text-rp-ink [overflow-wrap:anywhere]">{data.notes.meaning}</p>
              <p lang="bn" className="rp-reading whitespace-pre-line text-rp-ink [overflow-wrap:anywhere]">
                <Bold text={data.notes.text} />
              </p>
              <p className="rp-small text-rp-muted">{t("tafsirNotesCredit")}</p>
            </section>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Under the ayah, never in its place: the ayah itself stays the app's own complete text. */
export function AyahWords({ words }: { words: AyahWord[] }) {
  return (
    <ul dir="rtl" className="flex flex-wrap gap-x-4 gap-y-3">
      {words.map((word, i) => (
        <li key={i} className="flex max-w-40 flex-col items-center text-center">
          <span lang="ar" className="font-quran text-[24px] leading-[48px] text-rp-ink">{word.arabic}</span>
          <span lang={word.lang} dir="ltr" className="rp-small text-rp-muted">{word.meaning}</span>
        </li>
      ))}
    </ul>
  );
}
