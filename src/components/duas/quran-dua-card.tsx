import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { SourceLink } from "@/components/shared/source-link";
import { localizeAsciiDigits } from "@/lib/locale-number";
import { lastReadHref } from "@/lib/quran-last-read";
import { quranUrl } from "@/lib/quran-url";
import type { QuranDua } from "@/lib/quran-duas";
import { DuaActions } from "./dua-actions";

export function useQuranDuaTitle() {
  const locale = useLocale();
  return (dua: QuranDua) => `${locale.startsWith("bn") ? dua.nameBengali : dua.nameEnglish} ${localizeAsciiDigits(dua.ref, locale)}`;
}

/** One dua from the Quran: whole ayahs as the app's Quran has them, under their reference, with a link to read on. */
export function QuranDuaCard({ dua, headingLevel: Heading }: { dua: QuranDua; headingLevel: "h2" | "h3" }) {
  const t = useTranslations("duas");
  const tQuran = useTranslations("quranReader");
  const locale = useLocale();
  const bn = locale.startsWith("bn");
  const title = useQuranDuaTitle()(dua);
  const key = bn ? "bengali" : "english";
  const titleId = `quran-dua-${dua.ref}`;
  const text = () =>
    [
      dua.ayahs.map((a) => a.arabic).join("\n"),
      dua.ayahs.map((a) => a[key]).join("\n"),
      `${t("fromQuran", { title })}\n${tQuran("translationCredit")}\n${window.location.origin}${lastReadHref({ surah: dua.surah, ayah: dua.ayahs[0].ayah })}`,
    ].join("\n\n");
  return (
    <section
      aria-labelledby={titleId}
      data-testid={`quran-dua-${dua.ref}`}
      className="flex flex-col gap-3 rounded-rp-lg bg-rp-surface p-5 text-rp-ink shadow-rp-soft"
    >
      <Heading id={titleId} className="rp-row font-semibold">
        {title}
      </Heading>
      {dua.ayahs.map((a) => (
        <div key={a.ayah} className="space-y-2">
          <p lang="ar" dir="rtl" className="font-quran text-[26px] leading-[52px] [overflow-wrap:anywhere]">
            {a.arabic}
          </p>
          <p className="rp-reading-small text-rp-muted">{a[key]}</p>
        </div>
      ))}
      <p className="rp-caption text-rp-gold-text">
        <SourceLink href={quranUrl(dua.ref, locale)}>{t("fromQuran", { title })} · Quran.com</SourceLink>
      </p>
      <Link
        href={lastReadHref({ surah: dua.surah, ayah: dua.ayahs[0].ayah })}
        className="rp-small inline-flex min-h-11 items-center self-start rounded-rp-sm font-semibold text-rp-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-rp-focus"
      >
        {t("readInQuran")}
      </Link>
      <DuaActions id={dua.ref} title={title} text={text} />
    </section>
  );
}
