import { createFileRoute, notFound } from "@tanstack/react-router";
import { getSurahPageData } from "@/actions/quran-page";
import { QuranReader } from "@/components/quran/quran-reader";
import { pageHead, rootData } from "@/lib/seo";
import { savedSurah } from "@/lib/quran-offline";
import { formatLocalizedNumber } from "@/lib/locale-number";

// Port of src/app/(app)/quran/[surah]/page.tsx. `parseInt` as before (so "12abc" still means 12).
function parseSurah(param: string): number | null {
  const n = parseInt(param, 10);
  return Number.isNaN(n) || n < 1 || n > 114 ? null : n;
}

export const Route = createFileRoute("/_app/quran/$surah")({
  loader: async ({ params }) => {
    const n = parseSurah(params.surah);
    if (n === null) throw notFound();
    // Moving between surahs without a connection (or with the source down): the copy on this device.
    const saved = async () => {
      const text = typeof window === "undefined" ? null : await savedSurah(n);
      return text && { surahNumber: n, surah: text, siteUrl: "", text };
    };
    const data = await getSurahPageData(n).catch(async (error) => {
      const copy = await saved();
      if (!copy) throw error;
      return copy;
    });
    if (!data) throw notFound();
    return data.text ? data : ((await saved()) ?? data);
  },
  head: ({ loaderData, matches }) => {
    if (!loaderData) return {};
    const { surahNumber, surah } = loaderData;
    if (!surah) {
      // No surah row: keep the `_app` noindex and skip the canonical.
      return pageHead({ matches, fullTitle: `Surah ${surahNumber}`, description: `Surah ${surahNumber}` });
    }
    // One script per title: Bengali names and digits in bn, English in en (search snippets show these).
    const en = rootData(matches)?.locale === "en";
    const num = (v: number) => formatLocalizedNumber(v, en ? "en" : "bn");
    const surahName = surah.nameBengali?.startsWith("সূরা") ? surah.nameBengali : `সূরা ${surah.nameBengali || surah.nameEnglish}`;
    const meccan = surah.revelationPlace === "Mecca";
    const h = pageHead({
      matches,
      fullTitle: en
        ? `Surah ${surah.nameEnglish}: translation and recitation (Surah ${surah.surahNo})`
        : `${surahName}: বাংলা অনুবাদ ও তিলাওয়াত (সূরা ${num(surah.surahNo)})`,
      description: en
        ? `Read Surah ${surah.nameEnglish} (${surah.nameBengali}) in Arabic with English and Bengali translation, and listen to the recitation. ${surah.totalAyah} ayahs, ${meccan ? "Meccan" : "Medinan"}.`
        : `${surahName} (${surah.nameEnglish}) আরবি ও বাংলা অনুবাদসহ পড়ুন, তিলাওয়াত শুনুন। ${num(surah.totalAyah)} আয়াত, ${meccan ? "মাক্কি" : "মাদানি"}।`,
      canonicalPath: `/quran/${surahNumber}`,
    });
    // Overrides the `_app` noindex (the old page did the same): surah pages are public and in the sitemap.
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  component: SurahRoute,
});

function SurahRoute() {
  const { surahNumber, text } = Route.useLoaderData();
  return <QuranReader key={surahNumber} surahNumber={surahNumber} initialText={text} />;
}
