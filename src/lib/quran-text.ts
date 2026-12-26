// The Quran text as the reader, the offline copy and search share it. No server or browser imports.
import type { SurahDetail } from "@/lib/quran";

/** False while a source is missing text: such a surah is shown but never kept, so the next request tries again. */
export function hasAllTranslations({ ayahs, totalAyah }: SurahDetail): boolean {
  return ayahs.length === totalAyah && ayahs.every((a) => a.textEnglish?.trim() && a.textBengali?.trim());
}

/** The surah without its audio links and the unvowelled Arabic (nothing shows it): a third of the size. */
export function textOnly(surah: SurahDetail): SurahDetail {
  return { ...surah, audio: {}, ayahs: surah.ayahs.map((a) => ({ ...a, textArabicClean: "", audio: {} })) };
}
