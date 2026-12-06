import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  quranSurah: { findMany: vi.fn(), findUnique: vi.fn() },
  quranReciter: { findMany: vi.fn() },
  quranAyah: { count: vi.fn(), findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const EXTERNAL_LIST = [
  {
    surahName: "Al-Faatiha",
    surahNameArabic: "الفاتحة",
    surahNameArabicLong: "سورة الفاتحة",
    surahNameTranslation: "The Opening",
    revelationPlace: "Mecca",
    totalAyah: 7,
  },
];

const TRANSLATIONS_112 = {
  data: [
    { edition: { identifier: "en.sahih" }, ayahs: [{ numberInSurah: 1, text: "Say, He is Allah, [who is] One," }, { numberInSurah: 2, text: "Allah, the Eternal Refuge." }] },
    { edition: { identifier: "bn.bengali" }, ayahs: [{ numberInSurah: 1, text: "বলুন, তিনি আল্লাহ, এক," }, { numberInSurah: 2, text: "আল্লাহ অমুখাপেক্ষী।" }] },
  ],
};

const EXTERNAL_SURAH_112 = {
  surahName: "Al-Ikhlaas",
  surahNameArabic: "الإخلاص",
  surahNameArabicLong: "سورة الإخلاص",
  surahNameTranslation: "Sincerity",
  revelationPlace: "Mecca",
  totalAyah: 2,
  surahNo: 112,
  audio: {
    "1": { reciter: "Reciter One", url: "https://a.example/1.mp3", originalUrl: "https://b.example/1.mp3" },
  },
  english: ["Say, He is Allah, One.", "Allah, the Eternal."],
  arabic1: ["قُلْ هُوَ ٱللَّهُ أَحَدٌ", "ٱللَّهُ ٱلصَّمَدُ"],
  arabic2: ["قل هو الله احد", "الله الصمد"],
  bengali: ["বল, তিনিই আল্লাহ, এক-অদ্বিতীয়।", "আল্লাহ কারো মুখাপেক্ষী নন।"],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("quran service fallback", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
    prismaMock.quranSurah.findMany.mockReset();
    prismaMock.quranSurah.findUnique.mockReset();
    prismaMock.quranReciter.findMany.mockReset();
  });

  it("uses the external surah list when the DB query throws", async () => {
    prismaMock.quranSurah.findMany.mockRejectedValue(new Error("Can't reach database server"));
    fetchMock.mockResolvedValue(jsonResponse(EXTERNAL_LIST));

    const { fetchSurahList } = await import("./quran");
    const list = await fetchSurahList();

    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ surahNo: 1, nameEnglish: "Al-Faatiha", nameBengali: "আল-ফাতিহা" });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://quranapi.pages.dev/api/surah.json",
      expect.anything(),
    );
  });

  it("still uses the external surah list when the DB is empty", async () => {
    prismaMock.quranSurah.findMany.mockResolvedValue([]);
    fetchMock.mockResolvedValue(jsonResponse(EXTERNAL_LIST));

    const { fetchSurahList } = await import("./quran");
    expect(await fetchSurahList()).toHaveLength(1);
  });

  it("returns an empty list when both the DB and the external API fail", async () => {
    prismaMock.quranSurah.findMany.mockRejectedValue(new Error("db down"));
    fetchMock.mockResolvedValue(jsonResponse({}, 502));

    const { fetchSurahList } = await import("./quran");
    expect(await fetchSurahList()).toEqual([]);
  });

  it("loads a single surah from the external API when the DB query throws", async () => {
    prismaMock.quranSurah.findUnique.mockRejectedValue(new Error("db down"));
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes("alquran.cloud")
          ? jsonResponse(TRANSLATIONS_112)
          : jsonResponse(EXTERNAL_SURAH_112),
      ),
    );

    const { fetchSurah } = await import("./quran");
    const surah = await fetchSurah(112);

    expect(fetchMock).toHaveBeenCalledWith(
      "https://quranapi.pages.dev/api/112.json",
      expect.anything(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.alquran.cloud/v1/surah/112/editions/en.sahih,bn.bengali",
      expect.anything(),
    );
    expect(surah).not.toBeNull();
    expect(surah?.nameBengali).toBe("আল-ইখলাস");
    expect(surah?.audio["1"].reciter).toBe("Reciter One");
    expect(surah?.ayahs).toHaveLength(2);
    // Translations come from the Tanzil editions, never from quranapi.pages.dev.
    expect(surah?.ayahs[1]).toMatchObject({
      ayahNo: 2,
      textArabicClean: "الله الصمد",
      textEnglish: "Allah, the Eternal Refuge.",
      textBengali: "আল্লাহ অমুখাপেক্ষী।",
      audio: {},
    });
  });

  it("shows Arabic only when the licensed translations cannot be fetched", async () => {
    prismaMock.quranSurah.findUnique.mockRejectedValue(new Error("db down"));
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.includes("alquran.cloud") ? jsonResponse({}, 502) : jsonResponse(EXTERNAL_SURAH_112)),
    );

    const { fetchSurah } = await import("./quran");
    const surah = await fetchSurah(112);
    expect(surah?.ayahs[1]).toMatchObject({ textArabicClean: "الله الصمد", textEnglish: "", textBengali: "" });
  });

  it("does not shift translations onto the preceding ayah when a verse is missing", async () => {
    prismaMock.quranSurah.findUnique.mockResolvedValue(null);
    const edition = TRANSLATIONS_112.data[0];
    fetchMock.mockImplementation((url: string) => Promise.resolve(url.includes("alquran.cloud")
      ? jsonResponse({ data: [{ ...edition, ayahs: [edition.ayahs[1]] }] })
      : jsonResponse(EXTERNAL_SURAH_112)));

    const { fetchSurah } = await import("./quran");
    const surah = await fetchSurah(112);
    expect(surah?.ayahs[0].textEnglish).toBe("");
    expect(surah?.ayahs[1].textEnglish).toBe(edition.ayahs[1].text);
  });

  it("starts the translation request before the Arabic request finishes", async () => {
    prismaMock.quranSurah.findUnique.mockResolvedValue(null);
    let sendArabic!: (response: Response) => void;
    const arabicRequest = new Promise<Response>((resolve) => { sendArabic = resolve; });
    fetchMock.mockImplementation((url: string) =>
      url.includes("alquran.cloud") ? Promise.resolve(jsonResponse(TRANSLATIONS_112)) : arabicRequest,
    );

    const { fetchSurah } = await import("./quran");
    const pending = fetchSurah(112);
    try {
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 250 });
    } finally {
      sendArabic(jsonResponse(EXTERNAL_SURAH_112));
      await pending;
    }
    expect((await pending)?.ayahs[0].textEnglish).toBe(TRANSLATIONS_112.data[0].ayahs[0].text);
  });

  it("does not cache a surah response with missing translations", async () => {
    prismaMock.quranSurah.findUnique.mockResolvedValue(null);
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.includes("alquran.cloud") ? jsonResponse({}, 502) : jsonResponse(EXTERNAL_SURAH_112)),
    );

    const { handleQuran } = await import("../server/api/quran");
    const request = new Request("http://example.test/api/quran?surah=112");
    const degraded = await handleQuran(request);
    expect(degraded.status).toBe(200);
    expect(degraded.headers.get("cache-control")).toBe("no-store");

    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(TRANSLATIONS_112)));
    const recovered = await handleQuran(request);
    expect(recovered.status).toBe(200);
    expect(recovered.headers.get("cache-control")).toContain("s-maxage=604800");
    expect((await recovered.json()).ayahs[0].textEnglish).toBe(TRANSLATIONS_112.data[0].ayahs[0].text);
  });

  it("retries incomplete DB data until all ayahs and translations are present", async () => {
    const first = { ayahNo: 1, textArabic: "قُلْ هُوَ ٱللَّهُ أَحَدٌ", textEnglish: "English", textBengali: "বাংলা", audio: {} };
    const second = { ...first, ayahNo: 2 };
    const row = { surahNo: 112, totalAyah: 2, audio: {} };
    prismaMock.quranSurah.findUnique
      .mockResolvedValueOnce({ ...row, ayahs: [first] })
      .mockResolvedValueOnce({ ...row, ayahs: [first, { ...second, textBengali: " " }] })
      .mockResolvedValueOnce({ ...row, ayahs: [first, second] });

    const { handleQuran } = await import("../server/api/quran");
    const request = new Request("http://example.test/api/quran?surah=112");
    for (const expected of ["no-store", "no-store", "s-maxage=604800", "s-maxage=604800"]) {
      const response = await handleQuran(request);
      expect(response.headers.get("cache-control")).toContain(expected);
    }
    expect(prismaMock.quranSurah.findUnique).toHaveBeenCalledTimes(3);
  });

  it("returns null for a surah when both sources fail", async () => {
    prismaMock.quranSurah.findUnique.mockRejectedValue(new Error("db down"));
    fetchMock.mockRejectedValue(new Error("network down"));

    const { fetchSurah } = await import("./quran");
    expect(await fetchSurah(1)).toBeNull();
  });

  it("falls back to the external reciter list on a DB error", async () => {
    prismaMock.quranReciter.findMany.mockRejectedValue(new Error("db down"));
    fetchMock.mockResolvedValue(jsonResponse({ "2": "Reciter Two", "1": "Reciter One" }));

    const { fetchReciters } = await import("./quran");
    expect(await fetchReciters()).toEqual([
      { id: 1, name: "Reciter One" },
      { id: 2, name: "Reciter Two" },
    ]);
  });
});
