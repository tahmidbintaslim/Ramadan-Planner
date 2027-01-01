// The Quran text kept on this device, in Cache Storage: every surah that was opened, or all 114 on request.
// Public text only, never page HTML or anything about the reader, so sign-out leaves it alone. Without a connection
// public/sw.js answers /quran and /quran/N with public/offline-quran.html, which reads this same cache (it spells
// the cache name and keys again: change them in both places).
import { useEffect, useSyncExternalStore } from "react";
import quranFont from "@fontsource/amiri-quran/files/amiri-quran-arabic-400-normal.woff2?url";
import type { SurahDetail } from "@/lib/quran";
import { ayahsOf, indexAyahs, type AyahIndex } from "@/lib/quran-search";
import { QURAN_OFFLINE_KEY } from "@/lib/sign-out-cleanup";
import { hasAllTranslations, textOnly } from "@/lib/quran-text";

/** Not "ramadan-planner-…": the service worker deletes those with every new version. Bump when the text changes. */
export const QURAN_CACHE = "rp-quran-v1";
export const SURAH_COUNT = 114;
/** Measured over all 114 surahs: 4.9 MB of text on the device, 1.3 MB sent (compressed). */
export const QURAN_SIZE_MB = { device: 5, download: 1.3 };

const FONT_KEY = "/offline/amiri-quran.woff2";
const LANG_KEY = "/offline/lang";
const LIST_KEY = "/api/quran";
const PARALLEL = 4;

export const surahTextUrl = (surah: number) => `/api/quran?surah=${surah}&text=1`;

export interface QuranDownload {
  /** False in a browser that cannot keep files. */
  available: boolean;
  /** Surahs on this device; null until known. */
  saved: number | null;
  running: boolean;
  /** The last download stopped by itself (connection or storage). */
  failed: boolean;
}

const INITIAL: QuranDownload = { available: true, saved: null, running: false, failed: false };
let state = INITIAL;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<QuranDownload>): void {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

const supported = () => typeof caches !== "undefined";

async function savedNumbers(cache: Cache): Promise<Set<number>> {
  const urls = (await cache.keys()).map((request) => new URL(request.url));
  return new Set(urls.flatMap((u) => (u.searchParams.get("text") === "1" ? Number(u.searchParams.get("surah")) : [])));
}

const refresh = async (cache: Cache) => set({ saved: (await savedNumbers(cache)).size });

const jsonResponse = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

/** What offline-quran.html needs besides the text: the Arabic font and the language of the app. */
async function saveReaderFiles(cache: Cache): Promise<void> {
  await cache.put(LANG_KEY, new Response(document.documentElement.lang));
  if (await cache.match(FONT_KEY)) return;
  const font = await fetch(quranFont);
  if (font.ok) await cache.put(FONT_KEY, font);
}

/** Keeps an opened surah readable without a connection. Incomplete text is not kept. */
export async function saveSurah(surah: SurahDetail): Promise<void> {
  if (!supported() || !hasAllTranslations(surah)) return;
  try {
    const cache = await caches.open(QURAN_CACHE);
    await cache.put(surahTextUrl(surah.surahNo), jsonResponse(textOnly(surah)));
    await saveReaderFiles(cache);
    await refresh(cache);
  } catch {
    // Storage blocked or full: this surah just needs a connection next time.
  }
}

/** Keeps the names of the surahs, so the offline list can show them. */
export async function saveSurahList(list: unknown[]): Promise<void> {
  if (!supported() || list.length !== SURAH_COUNT) return;
  try {
    await (await caches.open(QURAN_CACHE)).put(LIST_KEY, jsonResponse(list));
  } catch {
    // As above.
  }
}

export async function savedSurah(surah: number): Promise<SurahDetail | null> {
  if (!supported()) return null;
  try {
    const hit = await (await caches.open(QURAN_CACHE)).match(surahTextUrl(surah));
    return hit ? ((await hit.json()) as SurahDetail) : null;
  } catch {
    return null;
  }
}

async function fetchSurahText(surah: number, signal: AbortSignal): Promise<Response> {
  const load = async () => {
    const response = await fetch(surahTextUrl(surah), { signal });
    if (!response.ok) throw new Error(`surah ${surah}: ${response.status}`);
    const text = (await response.json()) as SurahDetail;
    if (text.surahNo !== surah || !hasAllTranslations(text)) throw new Error(`surah ${surah}: incomplete text`);
    return jsonResponse(text);
  };
  // A weak connection or a busy source should not stop the download at once.
  for (const wait of [1000, 3000]) {
    try {
      return await load();
    } catch (error) {
      if (signal.aborted) throw error;
      await new Promise((resolve) => {
        setTimeout(resolve, wait);
        signal.addEventListener("abort", resolve, { once: true });
      });
    }
  }
  return load();
}

/** Keeps the whole Quran here from now on: the reader asked for it. */
export function downloadQuran(): Promise<void> {
  setQuranWanted(true);
  return fetchMissing();
}

/** Downloads the surahs that are not here yet, so an interrupted download goes on where it stopped. */
async function fetchMissing(): Promise<void> {
  if (controller || !supported()) return;
  const own = new AbortController();
  controller = own;
  set({ running: true, failed: false });
  let failed = false;
  const fail = (error: unknown) => {
    failed ||= !own.signal.aborted;
    // A full device would fail again on every visit.
    if ((error as Error)?.name === "QuotaExceededError") setQuranWanted(false);
  };
  const run = async () => {
    // Asks the browser not to clear this copy when space runs low; a "no" changes nothing here.
    navigator.storage?.persist?.().catch(() => {});
    const cache = await caches.open(QURAN_CACHE);
    const have = await savedNumbers(cache);
    const queue = Array.from({ length: SURAH_COUNT }, (_, i) => i + 1).filter((n) => !have.has(n));
    set({ saved: have.size });
    await saveReaderFiles(cache);
    if (!(await cache.match(LIST_KEY))) {
      const list = await fetch(LIST_KEY, { signal: own.signal });
      if (!list.ok) throw new Error("surah list");
      await cache.put(LIST_KEY, list);
    }
    // Settled, not raced: "stopped" must mean no worker is still writing.
    await Promise.all(
      Array.from({ length: PARALLEL }, async () => {
        try {
          for (let n = queue.shift(); n !== undefined && !own.signal.aborted; n = queue.shift()) {
            const text = await fetchSurahText(n, own.signal);
            if (declined()) return own.abort(); // cancelled or removed in another tab
            await cache.put(surahTextUrl(n), text);
            set({ saved: (state.saved ?? 0) + 1 });
          }
        } catch (error) {
          fail(error);
          own.abort();
        }
      }),
    );
    await refresh(cache);
  };
  try {
    // One tab at a time; the next one finds the files already here.
    await (navigator.locks ? navigator.locks.request("rp-quran-download", { signal: own.signal }, run) : run());
  } catch (error) {
    fail(error);
  }
  controller = null;
  set({ running: false, failed });
}

export function cancelQuranDownload(): void {
  setQuranWanted(false);
  controller?.abort();
}

const declined = () => {
  try {
    return localStorage.getItem(QURAN_OFFLINE_KEY) === "no";
  } catch {
    return false;
  }
};

export function setQuranWanted(wanted: boolean): void {
  try {
    localStorage.setItem(QURAN_OFFLINE_KEY, wanted ? "yes" : "no");
  } catch {
    // Storage blocked: the files could not be kept either.
  }
}

/** Starts or goes on with the download that was asked for (onboarding, an app closed halfway, back online). */
export async function resumeQuranDownload(): Promise<void> {
  if (!supported() || controller) return;
  const have = await caches.open(QURAN_CACHE).then(savedNumbers, () => null);
  if (have && have.size < SURAH_COUNT && !declined()) await fetchMissing();
}

/** Removes every saved surah, the ones kept by opening them included. */
export async function deleteSavedQuran(): Promise<void> {
  try {
    setQuranWanted(false);
    await caches.delete(QURAN_CACHE);
    set({ saved: 0, failed: false });
  } catch {
    // Storage blocked: nothing to remove.
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** The state of the copy on this device; a running download goes on while the reader visits other pages. */
export function useQuranDownload(): QuranDownload {
  useEffect(() => {
    if (supported()) caches.open(QURAN_CACHE).then(refresh).catch(() => set({ available: false }));
    else set({ available: false });
  }, []);
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}

/** The saved surahs, indexed: search without a connection looks through these. */
export async function savedSearchIndex(): Promise<AyahIndex> {
  if (!supported()) return [];
  try {
    const saved = [...(await savedNumbers(await caches.open(QURAN_CACHE)))].sort((a, b) => a - b);
    const surahs = await Promise.all(saved.map(savedSurah));
    return indexAyahs(surahs.flatMap((s) => (s ? ayahsOf(s) : [])));
  } catch {
    return [];
  }
}
