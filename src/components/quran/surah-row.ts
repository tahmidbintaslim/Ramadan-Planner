import type { SurahInfo } from "@/lib/quran";

export const surahName = (surah: SurahInfo | undefined, locale: string) =>
  surah && (locale.startsWith("bn") ? surah.nameBengali || surah.nameEnglish : surah.nameEnglish);

/** One linked row in the Quran lists. */
export const ROW =
  "flex min-h-16 items-center gap-3 px-4 py-2 outline-none transition-colors hover:bg-rp-accent-tint/60 focus-visible:bg-rp-accent-tint/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring";
