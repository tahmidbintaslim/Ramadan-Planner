// Server-only handler for GET /api/quran, ported from src/app/api/quran/route.ts.
import "@tanstack/react-start/server-only";
import { textOnly } from "@/lib/quran-text";
import { featureOn } from "@/config/features";
import { MAX_QUERY, searchAyahs } from "@/lib/quran-search";
import { guarded, json } from "./http";

export const QURAN_CACHE_LONG = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";
const NO_STORE = "no-store";
/** Quran Foundation allows keeping its texts for a week at most: a day in the browser, five on the CDN. */
const WORDS_CACHE = "public, max-age=86400, s-maxage=432000";

// The Quran service already falls back to the external API when the DB is
// empty or unreachable. These responses cover the case where both fail; they
// are never cached so the next request retries.
function unavailable(message: string) {
  return json(
    { ok: false, error: { code: "unavailable", message } },
    { status: 503, headers: { "Cache-Control": NO_STORE } },
  );
}

export function handleQuran(request: Request): Promise<Response> {
  return guarded("api/quran", () => run(request));
}

async function run(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const surahNumber = searchParams.get("surah");
  const recitersOnly = searchParams.get("reciters");

  try {
    // Lazy import: a broken Prisma/DB config is caught below too
    const { fetchSurahList, fetchSurah, fetchReciters, fetchSearchIndex, hasAllTranslations } = await import("@/lib/quran");

    // GET /api/quran?reciters=true → reciter list
    if (recitersOnly === "true") {
      const data = await fetchReciters();
      if (data.length === 0) {
        return unavailable("Reciter list is temporarily unavailable");
      }
      return json(data, { headers: { "Cache-Control": QURAN_CACHE_LONG } });
    }

    // GET /api/quran?q=words&offset=N → ayahs whose Bengali or English translation has the words
    const query = searchParams.get("q");
    if (query !== null) {
      const offset = Number(searchParams.get("offset") ?? 0);
      if (!query.trim() || query.length > MAX_QUERY || !Number.isInteger(offset) || offset < 0) {
        return json(
          { ok: false, error: { code: "invalid_query", message: `q must be 1 to ${MAX_QUERY} characters` } },
          { status: 400 },
        );
      }
      const index = await fetchSearchIndex();
      if (!index) return unavailable("Quran search is temporarily unavailable");
      return json(searchAyahs(index, query, offset), { headers: { "Cache-Control": QURAN_CACHE_LONG } });
    }

    // GET /api/quran?surah=N → full surah with ayahs
    if (surahNumber) {
      const num = parseInt(surahNumber, 10);
      if (isNaN(num) || num < 1 || num > 114) {
        return json(
          {
            ok: false,
            error: {
              code: "invalid_surah",
              message: "Surah number must be between 1 and 114",
            },
          },
          { status: 400 },
        );
      }

      const extra = searchParams.get("extra");
      if (extra !== null) return await quranExtra(num, extra, searchParams);

      const data = await fetchSurah(num);
      if (!data) {
        return unavailable("Surah is temporarily unavailable");
      }
      // GET /api/quran?surah=N&audioReciter=R → only that reciter's audio per ayah ({ayahNo: entry}): the page
      // already has the text from the server render, so it needs a few KB of links, not the whole surah again.
      const reciter = searchParams.get("audioReciter");
      if (reciter !== null) {
        const audio = Object.fromEntries(
          data.ayahs.map((a) => [a.ayahNo, a.audio[reciter] ?? a.audio["1"] ?? Object.values(a.audio)[0] ?? null]),
        );
        return json(audio, { headers: { "Cache-Control": QURAN_CACHE_LONG } });
      }
      // GET /api/quran?surah=N&text=1 → the text alone, for the copy kept on the device (src/lib/quran-offline.ts).
      const body = searchParams.get("text") === "1" ? textOnly(data) : data;
      return json(body, { headers: { "Cache-Control": hasAllTranslations(data) ? QURAN_CACHE_LONG : NO_STORE } });
    }

    // GET /api/quran → surah list (metadata)
    const data = await fetchSurahList();
    if (data.length === 0) {
      return unavailable("Surah list is temporarily unavailable");
    }
    return json(data, { headers: { "Cache-Control": QURAN_CACHE_LONG } });
  } catch (error) {
    console.error("[api/quran] unexpected error", error);
    return unavailable("Quran data is temporarily unavailable");
  }
}

/**
 * GET /api/quran?surah=N&extra=tafsir&ayah=A → the Bengali tafsir of one ayah
 * GET /api/quran?surah=N&extra=words&lang=bn|en → words with pronunciation and meaning per ayah
 * 404 while the feature is off; a source that is down ends in the caller's 503, which nothing keeps.
 */
async function quranExtra(surah: number, extra: string, params: URLSearchParams): Promise<Response> {
  const { fetchTafsir, fetchWords, wordsReady } = await import("@/server/quran-extras");
  if (extra === "tafsir" && featureOn("tafsir")) {
    const ayah = Number(params.get("ayah"));
    if (!Number.isInteger(ayah) || ayah < 1 || ayah > 286) {
      return json({ ok: false, error: { code: "invalid_ayah", message: "Ayah number must be between 1 and 286" } }, { status: 400 });
    }
    return json(await fetchTafsir(surah, ayah), { headers: { "Cache-Control": QURAN_CACHE_LONG } });
  }
  if (extra === "words" && featureOn("wordByWord") && wordsReady()) {
    return json(await fetchWords(surah, params.get("lang") === "en" ? "en" : "bn"), { headers: { "Cache-Control": WORDS_CACHE } });
  }
  return json({ ok: false, error: { code: "not_found", message: "Not available" } }, { status: 404, headers: { "Cache-Control": NO_STORE } });
}
