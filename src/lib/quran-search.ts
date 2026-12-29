// Finding a surah or an ayah by name, reference or words. One implementation for the server (GET /api/quran?q=) and
// for the text saved on this device; public/offline-quran.html carries its own small copy (a static page cannot import).
import type { SurahDetail, SurahInfo } from "@/lib/quran";
import type { LastRead } from "@/lib/quran-last-read";
import { BENGALI_WITHHELD, QURANENC_CREDIT } from "@/lib/quran-text";
import { toAsciiDigits } from "@/lib/locale-number";

export const MIN_QUERY = 2;
export const MAX_QUERY = 100;
export const RESULTS_PER_PAGE = 20;

export interface AyahText {
  surah: number;
  ayah: number;
  bengali: string;
  english: string;
}

export interface QuranSearchResults {
  total: number;
  results: AyahText[];
}

/**
 * Forgiving surah search: case, spaces, hyphens and apostrophes are ignored; Latin long vowels fold ("Yaa-Seen"
 * matches "yasin"); Bengali long and short i/u fold (ইয়াসিন matches ইয়াসীন). A leading "surah" and a final h
 * ("Baqarah") are dropped.
 */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/^\s*(সূরা|সুরা|sura[ht]?)[\s-]+(?=\S)/, "")
    .replace(/ah\s*$/, "a")
    .replace(/[\s\-'’`.]/g, "")
    .replace(/ী/g, "ি")
    .replace(/ূ/g, "ু")
    .replace(/aa+/g, "a")
    .replace(/ee+|ii+/g, "i")
    .replace(/oo+|uu+/g, "u");
}

export function matchesSurah(surah: SurahInfo, query: string): boolean {
  const q = normalizeSearch(toAsciiDigits(query));
  return [surah.nameEnglish, surah.nameTranslation, surah.nameArabic, surah.nameBengali, String(surah.surahNo)].some((name) =>
    normalizeSearch(name).includes(q),
  );
}

/** The surah a typed name means: its whole name (with or without "al-"), else how a name starts, else any part of one. */
function surahNamed(name: string, surahs: SurahInfo[]): SurahInfo | undefined {
  const find = (test: (n: string) => boolean) =>
    surahs.find((s) => [s.nameBengali, s.nameEnglish].some((n) => test(normalizeSearch(n)) || test(normalizeSearch(n.replace(/^[^-]{2,3}-/, "")))));
  return find((n) => n === name) ?? find((n) => n.startsWith(name)) ?? find((n) => n.includes(name));
}

/** "2:255", "২:২৫৫", "২ঃ২৫৫", "2.255", "2 255", "baqara 255" or "বাকারা ২৫৫" → that ayah, if the surah has it. */
export function parseReference(query: string, surahs: SurahInfo[]): LastRead | null {
  const q = toAsciiDigits(query).trim();
  const m = /^(.*?)[\s:ঃ./-]+(\d{1,3})$/.exec(q);
  if (!m) return null;
  const [, place, number] = m;
  const name = normalizeSearch(place);
  const surah = /^\d+$/.test(place)
    ? surahs.find((s) => s.surahNo === Number(place))
    : name && surahNamed(name, surahs);
  const ayah = Number(number);
  return surah && ayah >= 1 && ayah <= surah.totalAyah ? { surah: surah.surahNo, ayah } : null;
}

const WORDS = /[\p{L}\p{M}\p{N}'’‘\u200c\u200d]+/gu;

/** Spelling variants of one word that readers do not tell apart: ী/ি, ূ/ু, য/জ (নামায, নামাজ), the chandrabindu. */
function foldWord(word: string): string {
  return toAsciiDigits(word.toLowerCase().normalize("NFC"))
    .replace(/['’‘\u200c\u200dঁ]/g, "")
    .replace(/ী/g, "ি")
    .replace(/ূ/g, "ু")
    // Not the ya-phala (্য) and not য় (which NFC writes as য + ়).
    .replace(/(্?)য(?!়)/g, (whole, phala: string) => (phala ? whole : "জ"));
}

const wordsOf = (text: string) => (text.match(WORDS) ?? []).map(foldWord).filter(Boolean);

/** " word word word ": a query word matches at the start of a word (ধৈর্য finds ধৈর্যশীল; art does not find heart). */
const indexText = (text: string) => ` ${wordsOf(text).join(" ")} `;

export type AyahIndex = (AyahText & { bn: string; en: string })[];

export const indexAyahs = (ayahs: AyahText[]): AyahIndex =>
  ayahs.map((a) => ({ ...a, bn: a.bengali === BENGALI_WITHHELD ? "" : indexText(a.bengali.replace(QURANENC_CREDIT, "")), en: indexText(a.english) }));

export const ayahsOf = (surah: SurahDetail): AyahText[] =>
  surah.ayahs.map((a) => ({ surah: surah.surahNo, ayah: a.ayahNo, bengali: a.textBengali, english: a.textEnglish }));

/** Ayahs with every word of the query in one of the translations: the exact phrase first, then in the Quran's order. */
export function searchAyahs(index: AyahIndex, query: string, offset = 0): QuranSearchResults {
  const words = wordsOf(query);
  if (words.join("").length < MIN_QUERY) return { total: 0, results: [] };
  const phrase = ` ${words.join(" ")}`;
  const has = (text: string) => words.every((w) => text.includes(` ${w}`));
  const hits = index.filter((a) => has(a.bn) || has(a.en));
  const exact = (a: AyahIndex[number]) => a.bn.includes(phrase) || a.en.includes(phrase);
  const ranked = [...hits.filter(exact), ...hits.filter((a) => !exact(a))];
  return {
    total: hits.length,
    results: ranked.slice(offset, offset + RESULTS_PER_PAGE).map(({ surah, ayah, bengali, english }) => ({ surah, ayah, bengali, english })),
  };
}

export const matchesText = (text: string, query: string): boolean => {
  const words = wordsOf(query);
  const indexed = indexText(text);
  return words.length > 0 && words.every((w) => indexed.includes(` ${w}`));
};

/** The text in pieces, with the words the query found marked. The pieces join back to exactly the same text. */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const words = wordsOf(query);
  const parts: { text: string; hit: boolean }[] = [];
  let end = 0;
  for (const m of text.matchAll(WORDS)) {
    const folded = foldWord(m[0]);
    if (!words.some((w) => folded.startsWith(w))) continue;
    if (m.index > end) parts.push({ text: text.slice(end, m.index), hit: false });
    end = m.index + m[0].length;
    parts.push({ text: m[0], hit: true });
  }
  if (end < text.length) parts.push({ text: text.slice(end), hit: false });
  return parts;
}
