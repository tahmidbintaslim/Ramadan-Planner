import type { SurahDetail } from "./quran";

/** A complete chapter can use the long cache lifetime. Retry partial text on the next request. */
export function hasCompleteSurahTranslations({ ayahs, totalAyah }: SurahDetail): boolean {
    return ayahs.length > 0 && ayahs.length === totalAyah &&
        ayahs.every((ayah, index) => ayah.ayahNo === index + 1 && ayah.textEnglish?.trim() && ayah.textBengali?.trim());
}
