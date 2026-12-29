// Quran data service – reads from local Postgres (seeded from quranapi.pages.dev)
// Falls back to the external API when the DB is empty (pre-seed) or the
// query fails (database paused, unreachable or misconfigured).

import { prisma } from "@/lib/prisma";
import { cachedFetch, ttlCache } from "@/lib/ttl-cache";
import { indexAyahs, type AyahIndex, type AyahText } from "@/lib/quran-search";
import { bengaliMeaning } from "@/lib/ayah-meanings";
import { hasAllTranslations } from "@/lib/quran-text";

export { hasAllTranslations };

// ── Public types ─────────────────────────────────────────

export interface AudioEntry {
    reciter: string;
    url: string;
    originalUrl: string;
}

export interface SurahInfo {
    surahNo: number;
    nameArabic: string;
    nameArabicLong: string;
    nameEnglish: string;
    nameTranslation: string;
    nameBengali: string;
    revelationPlace: string;
    totalAyah: number;
}

export interface QuranAyah {
    ayahNo: number;
    textArabic: string;
    textArabicClean: string;
    textEnglish: string;
    textBengali: string;
    audio: Record<string, AudioEntry>;
}

export interface SurahDetail extends SurahInfo {
    audio: Record<string, AudioEntry>;
    ayahs: QuranAyah[];
}

export interface ReciterInfo {
    id: number;
    name: string;
}

// ── External API base (used only by seed script & fallback) ─

export const QURAN_API_BASE = "https://quranapi.pages.dev/api";
/**
 * The English and Bengali translations shown are Saheeh International and
 * Muhiuddin Khan, from Tanzil (free for non-commercial use with credit). The
 * fallback takes them from api.alquran.cloud, which serves the same editions;
 * quranapi.pages.dev carries a different, copyrighted English translation.
 */
export const TRANSLATIONS_API = "https://api.alquran.cloud/v1/surah";
const WHOLE_QURAN_API = "https://api.alquran.cloud/v1/quran";
export const TRANSLATION_EDITIONS = { english: "en.sahih", bengali: "bn.bengali" } as const;

// ── In-memory cache (server-side, per-instance) ──────────

const cache = new Map<string, { data: unknown; expiresAt: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 h

function getFromCache<T>(key: string): T | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        cache.delete(key);
        return null;
    }
    return entry.data as T;
}

function setCache(key: string, data: unknown): void {
    if (cache.size > 300) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
    }
    cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

// ── DB query helpers ─────────────────────────────────────

/**
 * Fetch list of all 114 surahs (metadata only, no ayahs).
 * Returns an empty array only when both the DB and the external API fail.
 */
export async function fetchSurahList(): Promise<SurahInfo[]> {
    const cacheKey = "surah-list";
    const cached = getFromCache<SurahInfo[]>(cacheKey);
    if (cached) return cached;

    let rows: SurahInfo[] = [];
    try {
        rows = await prisma.quranSurah.findMany({
            orderBy: { surahNo: "asc" },
            select: {
                surahNo: true,
                nameArabic: true,
                nameArabicLong: true,
                nameEnglish: true,
                nameTranslation: true,
                nameBengali: true,
                revelationPlace: true,
                totalAyah: true,
            },
        });
    } catch (error) {
        logDbFallback("surah list", error);
    }

    if (rows.length === 0) {
        // DB not seeded yet or unreachable – fall back to external API.
        // Not cached here so a recovered or freshly seeded DB wins next time.
        return fetchSurahListExternal();
    }

    setCache(cacheKey, rows);
    return rows;
}

/**
 * Fetch a full surah with ayahs (Arabic + English + Bengali + audio).
 * Returns null only when both the DB and the external API fail.
 */
export async function fetchSurah(surahNumber: number): Promise<SurahDetail | null> {
    const cacheKey = `surah-${surahNumber}`;
    const cached = getFromCache<SurahDetail>(cacheKey);
    if (cached) return cached;

    let row: Awaited<ReturnType<typeof findSurahWithAyahs>> = null;
    try {
        row = await findSurahWithAyahs(surahNumber);
    } catch (error) {
        logDbFallback(`surah ${surahNumber}`, error);
    }

    if (!row || row.ayahs.length === 0) {
        return fetchSurahExternal(surahNumber);
    }

    const detail: SurahDetail = {
        surahNo: row.surahNo,
        nameArabic: row.nameArabic,
        nameArabicLong: row.nameArabicLong,
        nameEnglish: row.nameEnglish,
        nameTranslation: row.nameTranslation,
        nameBengali: row.nameBengali,
        revelationPlace: row.revelationPlace,
        totalAyah: row.totalAyah,
        audio: row.audio as unknown as Record<string, AudioEntry>,
        ayahs: row.ayahs.map((a) => ({
            ayahNo: a.ayahNo,
            textArabic: a.textArabic,
            textArabicClean: a.textArabicClean,
            textEnglish: a.textEnglish,
            textBengali: bengaliMeaning(a.textBengali, row.surahNo, a.ayahNo),
            audio: a.audio as unknown as Record<string, AudioEntry>,
        })),
    };

    if (hasAllTranslations(detail)) setCache(cacheKey, detail);
    return detail;
}

function findSurahWithAyahs(surahNumber: number) {
    return prisma.quranSurah.findUnique({
        where: { surahNo: surahNumber },
        include: {
            ayahs: {
                orderBy: { ayahNo: "asc" },
            },
        },
    });
}

const TOTAL_AYAHS = 6236;

/**
 * Every ayah's two translations, indexed for search and kept in memory (about 10 MB) for a day. Null when neither
 * the DB nor the external API has the complete text; that is not kept, so the next search tries again.
 */
export async function fetchSearchIndex(): Promise<AyahIndex | null> {
    try {
        return await ttlCache("quran-search-index", CACHE_TTL_MS, async () => {
            let ayahs: AyahText[] = [];
            try {
                const rows = await prisma.quranAyah.findMany({
                    orderBy: [{ surahNo: "asc" }, { ayahNo: "asc" }],
                    select: { surahNo: true, ayahNo: true, textBengali: true, textEnglish: true },
                });
                ayahs = rows.map((r) => ({ surah: r.surahNo, ayah: r.ayahNo, bengali: bengaliMeaning(r.textBengali, r.surahNo, r.ayahNo), english: r.textEnglish }));
            } catch (error) {
                logDbFallback("search", error);
            }
            if (ayahs.length !== TOTAL_AYAHS) ayahs = await fetchTranslationsExternal();
            if (ayahs.length !== TOTAL_AYAHS) throw new Error("incomplete Quran text");
            return indexAyahs(ayahs);
        });
    } catch {
        return null;
    }
}

/**
 * Fetch available reciters.
 */
export async function fetchReciters(): Promise<ReciterInfo[]> {
    const cacheKey = "reciters";
    const cached = getFromCache<ReciterInfo[]>(cacheKey);
    if (cached) return cached;

    let data: ReciterInfo[] = [];
    try {
        const rows = await prisma.quranReciter.findMany({
            orderBy: { id: "asc" },
        });
        data = rows.map((r) => ({ id: r.id, name: r.name }));
    } catch (error) {
        logDbFallback("reciters", error);
    }

    if (data.length === 0) {
        return fetchRecitersExternal();
    }

    setCache(cacheKey, data);
    return data;
}

/**
 * Fetch a random ayah for "Verse of the Day" style display.
 */
export async function fetchRandomAyah(): Promise<{
    surahNo: number;
    surahName: string;
    ayahNo: number;
    textArabic: string;
    textBengali: string;
    textEnglish: string;
} | null> {
    let ayah;
    try {
        const count = await prisma.quranAyah.count();
        if (count === 0) return null;

        const skip = Math.floor(Math.random() * count);
        ayah = await prisma.quranAyah.findFirst({
            skip,
            include: { surah: { select: { nameArabic: true } } },
        });
    } catch (error) {
        logDbFallback("random ayah", error);
        return null;
    }

    if (!ayah) return null;

    return {
        surahNo: ayah.surahNo,
        surahName: ayah.surah.nameArabic,
        ayahNo: ayah.ayahNo,
        textArabic: ayah.textArabic,
        textBengali: bengaliMeaning(ayah.textBengali, ayah.surahNo, ayah.ayahNo),
        textEnglish: ayah.textEnglish,
    };
}

// ── External API fallback (pre-seed or DB error) ─────────

function logDbFallback(what: string, error: unknown): void {
    const reason = error instanceof Error ? error.name : "unknown error";
    console.warn(`[quran] DB read failed for ${what} (${reason}); using external API`);
}

interface ExtSurah {
    surahName: string;
    surahNameArabic: string;
    surahNameArabicLong: string;
    surahNameTranslation: string;
    revelationPlace: string;
    totalAyah: number;
}

export interface ExtSurahDetail extends ExtSurah {
    surahNo?: number;
    audio?: Record<string, AudioEntry>;
    english?: string[];
    arabic1?: string[];
    arabic2?: string[];
    bengali?: string[];
}

async function fetchSurahListExternal(): Promise<SurahInfo[]> {
    try {
        const res = await cachedFetch(`${QURAN_API_BASE}/surah.json`, 604800);
        if (!res.ok) return [];
        const data: ExtSurah[] = await res.json();
        return data.map((s, i) => ({
            surahNo: i + 1,
            nameArabic: s.surahNameArabic,
            nameArabicLong: s.surahNameArabicLong,
            nameEnglish: s.surahName,
            nameTranslation: s.surahNameTranslation,
            nameBengali: SURAH_NAMES_BN[i + 1] ?? s.surahName,
            revelationPlace: s.revelationPlace,
            totalAyah: s.totalAyah,
        }));
    } catch {
        return [];
    }
}

/**
 * Map one surah from quranapi.pages.dev (`/api/{n}.json`) to SurahDetail.
 * The per-surah file carries chapter audio only, so ayah audio stays empty.
 */
export function mapExternalSurah(
    surahNumber: number,
    data: ExtSurahDetail,
): SurahDetail | null {
    const arabic = data.arabic1 ?? [];
    if (arabic.length === 0) return null;

    const ayahs: QuranAyah[] = arabic.map((textArabic, i) => ({
        ayahNo: i + 1,
        textArabic,
        textArabicClean: data.arabic2?.[i] ?? "",
        textEnglish: data.english?.[i] ?? "",
        textBengali: data.bengali?.[i] ?? "",
        audio: {},
    }));

    const audio: Record<string, AudioEntry> = {};
    for (const [id, entry] of Object.entries(data.audio ?? {})) {
        audio[id] = { reciter: entry.reciter, url: entry.url, originalUrl: entry.originalUrl };
    }

    return {
        surahNo: surahNumber,
        nameArabic: data.surahNameArabic,
        nameArabicLong: data.surahNameArabicLong,
        nameEnglish: data.surahName,
        nameTranslation: data.surahNameTranslation,
        nameBengali: SURAH_NAMES_BN[surahNumber] ?? data.surahName,
        revelationPlace: data.revelationPlace,
        totalAyah: data.totalAyah,
        audio,
        ayahs,
    };
}

async function fetchSurahExternal(surahNumber: number): Promise<SurahDetail | null> {
    try {
        const res = await cachedFetch(`${QURAN_API_BASE}/${surahNumber}.json`, 604800);
        if (!res.ok) return null;
        const data: ExtSurahDetail = await res.json();
        const surah = mapExternalSurah(surahNumber, data);
        if (!surah) return null;
        // Translations come only from the licensed editions; without them the reader shows Arabic only.
        const tr = await fetchTranslations(surahNumber);
        surah.ayahs = surah.ayahs.map((a) => ({
            ...a,
            textEnglish: tr?.english.get(a.ayahNo) ?? "",
            textBengali: bengaliMeaning(tr?.bengali.get(a.ayahNo) ?? "", surahNumber, a.ayahNo),
        }));
        return surah;
    } catch {
        return null;
    }
}

type AlQuranEditions = {
    data?: { edition?: { identifier?: string }; ayahs?: { numberInSurah?: number; text?: string }[] }[];
};
type NumberedTranslations = { english: Map<number, string>; bengali: Map<number, string> };

async function fetchTranslations(surahNumber: number): Promise<NumberedTranslations | null> {
    try {
        const ids = `${TRANSLATION_EDITIONS.english},${TRANSLATION_EDITIONS.bengali}`;
        const res = await cachedFetch(`${TRANSLATIONS_API}/${surahNumber}/editions/${ids}`, 604800);
        if (!res.ok) return null;
        const body: AlQuranEditions = await res.json();
        const texts = (id: string) => {
            const numbered = new Map<number, string>();
            for (const ayah of body.data?.find((e) => e.edition?.identifier === id)?.ayahs ?? []) {
                const n = ayah.numberInSurah;
                if (typeof n === "number" && Number.isInteger(n) && n > 0 && typeof ayah.text === "string") {
                    numbered.set(n, ayah.text);
                }
            }
            return numbered;
        };
        return { english: texts(TRANSLATION_EDITIONS.english), bengali: texts(TRANSLATION_EDITIONS.bengali) };
    } catch {
        return null;
    }
}

/** Both translations of the whole Quran, from the same two editions as fetchTranslations. */
async function fetchTranslationsExternal(): Promise<AyahText[]> {
    type Edition = { data?: { surahs?: { number: number; ayahs: { numberInSurah: number; text: string }[] }[] } };
    const edition = async (id: string) => {
        const res = await fetch(`${WHOLE_QURAN_API}/${id}`, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error(`${id}: ${res.status}`);
        return ((await res.json()) as Edition).data?.surahs ?? [];
    };
    const [bn, en] = await Promise.all([edition(TRANSLATION_EDITIONS.bengali), edition(TRANSLATION_EDITIONS.english)]);
    return bn.flatMap((surah, i) =>
        surah.ayahs.map((a, j) => ({
            surah: surah.number,
            ayah: a.numberInSurah,
            bengali: bengaliMeaning(a.text, surah.number, a.numberInSurah),
            english: en[i]?.ayahs[j]?.text ?? "",
        })),
    );
}

async function fetchRecitersExternal(): Promise<ReciterInfo[]> {
    try {
        const res = await cachedFetch(`${QURAN_API_BASE}/reciters.json`, 604800);
        if (!res.ok) return [];
        const data: Record<string, string> = await res.json();
        return Object.entries(data)
            .map(([id, name]) => ({ id: Number(id), name }))
            .filter((r) => Number.isInteger(r.id) && typeof r.name === "string")
            .sort((a, b) => a.id - b.id);
    } catch {
        return [];
    }
}

// ── Bengali surah names (all 114) ────────────────────────

export const SURAH_NAMES_BN: Record<number, string> = {
    1: "আল-ফাতিহা",
    2: "আল-বাকারা",
    3: "আলে ইমরান",
    4: "আন-নিসা",
    5: "আল-মায়িদা",
    6: "আল-আনআম",
    7: "আল-আরাফ",
    8: "আল-আনফাল",
    9: "আত-তাওবা",
    10: "ইউনুস",
    11: "হুদ",
    12: "ইউসুফ",
    13: "আর-রাদ",
    14: "ইবরাহীম",
    15: "আল-হিজর",
    16: "আন-নাহল",
    17: "আল-ইসরা",
    18: "আল-কাহফ",
    19: "মারইয়াম",
    20: "ত্বা-হা",
    21: "আল-আম্বিয়া",
    22: "আল-হাজ্জ",
    23: "আল-মু'মিনূন",
    24: "আন-নূর",
    25: "আল-ফুরকান",
    26: "আশ-শুআরা",
    27: "আন-নামল",
    28: "আল-কাসাস",
    29: "আল-আনকাবূত",
    30: "আর-রূম",
    31: "লুকমান",
    32: "আস-সাজদা",
    33: "আল-আহযাব",
    34: "সাবা",
    35: "ফাতির",
    36: "ইয়াসীন",
    37: "আস-সাফফাত",
    38: "সোয়াদ",
    39: "আয-যুমার",
    40: "গাফির",
    41: "ফুসসিলাত",
    42: "আশ-শূরা",
    43: "আয-যুখরুফ",
    44: "আদ-দুখান",
    45: "আল-জাসিয়া",
    46: "আল-আহকাফ",
    47: "মুহাম্মাদ",
    48: "আল-ফাতহ",
    49: "আল-হুজুরাত",
    50: "ক্বাফ",
    51: "আয-যারিয়াত",
    52: "আত-তূর",
    53: "আন-নাজম",
    54: "আল-কামার",
    55: "আর-রাহমান",
    56: "আল-ওয়াকিয়া",
    57: "আল-হাদীদ",
    58: "আল-মুজাদালা",
    59: "আল-হাশর",
    60: "আল-মুমতাহিনা",
    61: "আস-সফ",
    62: "আল-জুমু'আ",
    63: "আল-মুনাফিকূন",
    64: "আত-তাগাবুন",
    65: "আত-তালাক",
    66: "আত-তাহরীম",
    67: "আল-মুলক",
    68: "আল-কলম",
    69: "আল-হাক্কা",
    70: "আল-মাআরিজ",
    71: "নূহ",
    72: "আল-জিন",
    73: "আল-মুযযাম্মিল",
    74: "আল-মুদ্দাসসির",
    75: "আল-কিয়ামা",
    76: "আল-ইনসান",
    77: "আল-মুরসালাত",
    78: "আন-নাবা",
    79: "আন-নাযিআত",
    80: "আবাসা",
    81: "আত-তাকবীর",
    82: "আল-ইনফিতার",
    83: "আল-মুতাফফিফীন",
    84: "আল-ইনশিকাক",
    85: "আল-বুরূজ",
    86: "আত-তারিক",
    87: "আল-আ'লা",
    88: "আল-গাশিয়া",
    89: "আল-ফাজর",
    90: "আল-বালাদ",
    91: "আশ-শামস",
    92: "আল-লাইল",
    93: "আদ-দুহা",
    94: "আল-ইনশিরাহ",
    95: "আত-তীন",
    96: "আল-আলাক",
    97: "আল-কদর",
    98: "আল-বায়্যিনা",
    99: "আয-যিলযাল",
    100: "আল-আদিয়াত",
    101: "আল-কারিআ",
    102: "আত-তাকাসুর",
    103: "আল-আসর",
    104: "আল-হুমাযা",
    105: "আল-ফীল",
    106: "কুরাইশ",
    107: "আল-মাঊন",
    108: "আল-কাউসার",
    109: "আল-কাফিরূন",
    110: "আন-নাসর",
    111: "আল-লাহাব",
    112: "আল-ইখলাস",
    113: "আল-ফালাক",
    114: "আন-নাস",
};
