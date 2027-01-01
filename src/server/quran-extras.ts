// Tafsir, and each word with its pronunciation and meaning, for the Quran reader: read from its publisher when somebody opens it and
// kept by the CDN, never in this repository. The texts are passed on unchanged; docs/quran-extras.md has the terms.
import "@tanstack/react-start/server-only";
import { ttlCache } from "@/lib/ttl-cache";
import type { AyahTafsir, AyahWord } from "@/lib/quran-extras";

const QURANENC = "https://quranenc.com/api/v1/translation/aya";
const QF_AUTH = "https://oauth2.quran.foundation/oauth2/token";
const QF_VERSES = "https://apis.quran.foundation/content/api/v4/verses/by_chapter";
const TIMEOUT_MS = 15_000;

// Left over from an old Bengali font: 1,049 ayahs of the short tafsir have them (2:255 for one). Never retype such a text.
const DAMAGED = /[\u00a1-\u00ff\u0152-\u0192\u201a\u2030-\u203a]/;

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${new URL(url).host}: ${res.status}`);
  return (await res.json()) as T;
}

async function quranEnc(key: string, surah: number, ayah: number) {
  type Answer = { result?: { sura: string; aya: string; translation: string; footnotes: string | null } };
  const { result } = await getJson<Answer>(`${QURANENC}/${key}/${surah}/${ayah}`);
  if (Number(result?.sura) !== surah || Number(result?.aya) !== ayah || !result?.translation) throw new Error(`${key} ${surah}:${ayah}: wrong answer`);
  return { translation: result.translation, notes: result.footnotes ?? "" };
}

export async function fetchTafsir(surah: number, ayah: number): Promise<AyahTafsir> {
  const [short, zakaria] = await Promise.all([quranEnc("bengali_mokhtasar", surah, ayah), quranEnc("bengali_zakaria", surah, ayah)]);
  return {
    short: DAMAGED.test(short.translation) ? null : short.translation,
    // The numbers in the notes ([১]) point into this translation, so the two stay together.
    notes: zakaria.notes && !DAMAGED.test(zakaria.translation + zakaria.notes) ? { meaning: zakaria.translation, text: zakaria.notes } : null,
  };
}

export const wordsReady = () => Boolean(process.env.QF_CLIENT_ID && process.env.QF_CLIENT_SECRET);

function quranFoundationToken(): Promise<string> {
  // The token lasts an hour.
  return ttlCache("qf-token", 50 * 60_000, async () => {
    const basic = Buffer.from(`${process.env.QF_CLIENT_ID}:${process.env.QF_CLIENT_SECRET}`).toString("base64");
    const { access_token } = await getJson<{ access_token?: string }>(QF_AUTH, {
      method: "POST",
      headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials&scope=content.quran.read%20content.translations.read",
    });
    if (!access_token) throw new Error("quran.foundation: no token");
    return access_token;
  });
}

/** Each ayah's words with their pronunciation in Latin letters and their meaning, by ayah number. A word without a meaning in `lang` comes in English. */
export async function fetchWords(surah: number, lang: "bn" | "en"): Promise<Record<number, AyahWord[]>> {
  type Word = { char_type_name: string; text_uthmani?: string; transliteration?: { text?: string | null }; translation?: { text?: string | null; language_name?: string } };
  type Page = { verses: { verse_number: number; words: Word[] }[]; pagination: { total_pages: number; total_records: number } };
  const headers = { "x-auth-token": await quranFoundationToken(), "x-client-id": process.env.QF_CLIENT_ID ?? "" };
  const page = (n: number) => getJson<Page>(`${QF_VERSES}/${surah}?language=${lang}&words=true&word_fields=text_uthmani&per_page=50&page=${n}`, { headers });
  const first = await page(1);
  const rest = await Promise.all(Array.from({ length: first.pagination.total_pages - 1 }, (_, i) => page(i + 2)));
  const verses = [first, ...rest].flatMap((p) => p.verses);
  if (verses.length !== first.pagination.total_records) throw new Error(`words ${surah}: incomplete`);
  return Object.fromEntries(
    verses.map((v) => [
      v.verse_number,
      v.words
        .filter((w) => w.char_type_name === "word")
        .map(
          (w): AyahWord => ({
            arabic: w.text_uthmani ?? "",
            sound: w.transliteration?.text ?? "",
            meaning: w.translation?.text ?? "",
            lang: w.translation?.language_name === "bengali" ? "bn" : "en",
          }),
        ),
    ]),
  );
}
