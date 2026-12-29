// The hadiths on /hadith. hadith.json holds published texts word for word (never written, translated or shortened here),
// each with its narrator line, grade and source. Shown only when FEATURES.hadith is on: a scholar has to approve them first.
import texts from "./hadith.json";

type Bilingual = { bn: string; en: string };

export interface Hadith {
  id: string;
  /** The publisher's own category. */
  topic: Bilingual;
  title: Bilingual;
  arabic: string;
  text: Bilingual;
  grade: Bilingual;
  /** Where the hadith is recorded ("Bukhari and Muslim"). */
  source: Bilingual;
  /** The publisher's page for this hadith. */
  url: string;
}

export const HADITHS: readonly Hadith[] = texts as Hadith[];
