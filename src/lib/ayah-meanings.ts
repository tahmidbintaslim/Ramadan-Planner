// Server-side only (quran.ts), so texts waiting for a scholar never reach the browser files.
import { FEATURES } from "@/config/features";
import { BENGALI_WITHHELD, QURANENC_CREDIT, shownBengali } from "@/lib/quran-text";
import texts from "./ayah-meanings.json";

/** An ayah's Bengali meaning: ours, or where ours is damaged the QuranEnc text once a scholar has approved it, with its credit. */
export function bengaliMeaning(text: string, surah: number, ayah: number, approved: boolean = FEATURES.ayahMeanings): string {
  const shown = shownBengali(text);
  const other = (texts as Record<string, string>)[`${surah}:${ayah}`];
  return approved && shown === BENGALI_WITHHELD && other ? `${other}${QURANENC_CREDIT}` : shown;
}
