// Duas that are ayahs of the Quran: this file holds only which ayahs, and the topic each is listed under. The texts in
// quran-duas.json are copied by scripts/build-quran-duas.ts, word for word and whole ayahs, from the app's own Quran source.
// Shown only when FEATURES.quranDuas is on: a scholar has to approve the selection first (docs/quran-duas.md).
import texts from "./quran-duas.json";

export const QURAN_DUA_TOPICS = ["guidance", "forgiveness", "goodness", "family", "patience", "work"] as const;
export type QuranDuaTopic = (typeof QURAN_DUA_TOPICS)[number];

/** "surah:ayah" or "surah:from-to" by topic. After a change run `npx tsx scripts/build-quran-duas.ts`. */
export const QURAN_DUA_REFS: Record<QuranDuaTopic, readonly string[]> = {
  guidance: ["1:6-7", "3:8", "3:53", "3:193", "5:83", "18:10", "66:8"],
  forgiveness: ["2:286", "3:16", "3:147", "7:23", "11:47", "14:41", "21:87", "23:109", "23:118", "28:16", "59:10", "71:28"],
  goodness: ["2:201", "3:191", "3:192", "3:194", "25:65", "26:83-85", "26:87"],
  family: ["2:128", "3:38", "14:40", "17:24", "21:89", "25:74", "37:100", "46:15"],
  patience: ["2:250", "7:126", "10:85-86", "12:101", "21:83", "23:97-98", "28:21", "28:24", "60:4", "60:5", "66:11"],
  work: ["2:127", "17:80", "20:25-28", "20:114", "23:29", "27:19"],
};

export interface QuranDuaText {
  ref: string;
  surah: number;
  nameBengali: string;
  nameEnglish: string;
  ayahs: { ayah: number; arabic: string; bengali: string; english: string }[];
}

export interface QuranDua extends QuranDuaText {
  topic: QuranDuaTopic;
}

const byRef = new Map((texts as QuranDuaText[]).map((t) => [t.ref, t]));

export const QURAN_DUAS: readonly QuranDua[] = QURAN_DUA_TOPICS.flatMap((topic) =>
  QURAN_DUA_REFS[topic].flatMap((ref) => {
    const text = byRef.get(ref);
    return text ? [{ ...text, topic }] : [];
  }),
);
