import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURES } from "@/config/features";
import { clearTtlCache } from "@/lib/ttl-cache";
import { handleQuran } from "@/server/api/quran";

// Without a database here, the real module cannot load.
vi.mock("@/lib/quran", () => ({ fetchSurahList: vi.fn(), fetchSurah: vi.fn(), fetchReciters: vi.fn(), fetchSearchIndex: vi.fn(), hasAllTranslations: vi.fn() }));

// Placeholders, not tafsir: whatever the publisher sends must come out unchanged, or not at all.
const flags = FEATURES as Record<string, boolean>;
const enc = (surah: number, ayah: number, translation: string, footnotes: string | null = null) =>
  Response.json({ result: { sura: String(surah), aya: String(ayah), translation, footnotes } });
const get = (query: string) => handleQuran(new Request(`https://app.test/api/quran?${query}`));
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("QF_CLIENT_ID", "id");
  vi.stubEnv("QF_CLIENT_SECRET", "test-secret");
  Object.assign(flags, { tafsir: true, wordByWord: true });
  clearTtlCache();
});
afterEach(() => {
  Object.assign(flags, { tafsir: false, wordByWord: false });
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /api/quran?extra=tafsir", () => {
  const answer = (short: string, meaning: string, notes: string | null) =>
    fetchMock.mockImplementation(async (url) => (url.includes("mokhtasar") ? enc(1, 2, short) : enc(1, 2, meaning, notes)));

  it("passes both texts on unchanged", async () => {
    answer("২. নমুনা (مثال)", "অর্থ [১]", "[১] <b>টীকা</b>\n\nদুই");
    const res = await get("surah=1&extra=tafsir&ayah=2");
    expect(await res.json()).toEqual({ short: "২. নমুনা (مثال)", notes: { meaning: "অর্থ [১]", text: "[১] <b>টীকা</b>\n\nদুই" } });
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=604800");
  });

  it("leaves out a damaged text, and notes that do not exist", async () => {
    for (const broken of ["কোন ত্রæটিও নেই", "নমু\u201aনা"]) {
      answer(broken, "অর্থ", null);
      expect(await (await get("surah=1&extra=tafsir&ayah=2")).json()).toEqual({ short: null, notes: null });
    }
  });

  it("never shows another ayah's text: 503, not kept", async () => {
    fetchMock.mockImplementation(async () => enc(1, 3, "নমুনা"));
    const res = await get("surah=1&extra=tafsir&ayah=2");
    expect(res.status).toBe(503);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("400 for a bad ayah", async () => {
    for (const ayah of ["", "0", "287", "1.5", "x"]) expect((await get(`surah=1&extra=tafsir&ayah=${ayah}`)).status).toBe(400);
  });
});

describe("GET /api/quran?extra=words", () => {
  const word = (text: string) => ({
    char_type_name: "word", text_uthmani: `ع${text}`, transliteration: { text: `s${text}` }, translation: { text: `m${text}`, language_name: "bengali" },
  });
  const verse = (n: number) => ({ verse_number: n, words: [word(String(n)), { char_type_name: "end", text_uthmani: "١" }] });
  const pages = (total: number) =>
    fetchMock.mockImplementation(async (url) => {
      if (url.includes("oauth2")) return Response.json({ access_token: "token" });
      const n = Number(new URL(url).searchParams.get("page"));
      return Response.json({ verses: [verse(n)], pagination: { total_pages: 2, total_records: total } });
    });

  it("joins every page, without the ayah-end marks, and is kept for less than a week", async () => {
    pages(2);
    const res = await get("surah=2&extra=words&lang=bn");
    expect(await res.json()).toEqual({
      1: [{ arabic: "ع1", sound: "s1", meaning: "m1", lang: "bn" }],
      2: [{ arabic: "ع2", sound: "s2", meaning: "m2", lang: "bn" }],
    });
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400, s-maxage=432000");
    expect(fetchMock.mock.calls.filter(([url]) => url.includes("oauth2"))).toHaveLength(1);
  });

  it("503 when ayahs are missing", async () => {
    pages(3);
    expect((await get("surah=2&extra=words")).status).toBe(503);
  });

  it("404 without the keys", async () => {
    vi.stubEnv("QF_CLIENT_SECRET", "");
    expect((await get("surah=2&extra=words")).status).toBe(404);
  });
});

it("404 and no request while the features are off, or for an unknown extra", async () => {
  expect((await get("surah=1&extra=other")).status).toBe(404);
  Object.assign(flags, { tafsir: false, wordByWord: false });
  for (const query of ["extra=tafsir&ayah=1", "extra=words"]) expect((await get(`surah=1&${query}`)).status).toBe(404);
  expect(fetchMock).not.toHaveBeenCalled();
});
