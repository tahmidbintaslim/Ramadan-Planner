import { toAsciiDigits } from "./locale-number";

/**
 * The page on Quran.com for the ayah (or range) a reference names: "2:185", "সূরা বাকারা ২:১৮৫", "1:6-7".
 * null when the text names no ayah.
 */
export function quranUrl(reference: string, locale: string): string | null {
  const [, surah, ayahs] = /(?<!\d)(\d{1,3}):(\d{1,3}(?:[-–]\d{1,3})?)(?!\d)/.exec(toAsciiDigits(reference)) ?? [];
  if (!surah || Number(surah) < 1 || Number(surah) > 114) return null;
  return `https://quran.com/${locale.startsWith("bn") ? "bn/" : ""}${Number(surah)}/${ayahs.replace("–", "-")}`;
}
