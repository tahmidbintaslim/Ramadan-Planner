import { describe, expect, it } from "vitest";
import type { SurahInfo } from "@/lib/quran";
import { highlight, indexAyahs, normalizeSearch, parseReference, searchAyahs } from "./quran-search";

describe("normalizeSearch", () => {
  const hit = (name: string, query: string) => normalizeSearch(name).includes(normalizeSearch(query));
  it("folds Bengali long and short vowels", () => {
    expect(hit("ইয়াসীন", "ইয়াসিন")).toBe(true);
  });
  it("ignores case, hyphens and long-vowel spellings in Latin", () => {
    expect(hit("Ya-Sin", "yasin")).toBe(true);
    expect(hit("Yaa-Seen", "yasin")).toBe(true);
    expect(hit("Al-Baqara", "al baqara")).toBe(true);
  });
  it("still rejects unrelated names", () => {
    expect(hit("Al-Kahf", "yasin")).toBe(false);
  });
});

const surah = (surahNo: number, nameEnglish: string, nameBengali: string, totalAyah: number): SurahInfo => ({
  surahNo, nameEnglish, nameBengali, totalAyah, nameArabic: "", nameArabicLong: "", nameTranslation: "", revelationPlace: "Mecca",
});
const SURAHS = [surah(1, "Al-Faatiha", "আল-ফাতিহা", 7), surah(2, "Al-Baqara", "আল-বাকারা", 286)];

describe("parseReference", () => {
  it.each(["2:255", "২:২৫৫", "২ঃ২৫৫", "2.255", "2 255", "2 : 255", "baqara 255", "বাকারা ২৫৫", "al-baqara:255"])("reads %s", (q) => {
    expect(parseReference(q, SURAHS)).toEqual({ surah: 2, ayah: 255 });
  });
  it.each(["2", "2:287", "1:8", "115:1", "2:0", "ধৈর্য", "", ":5", "patience 5"])("is null for %j", (q) => {
    expect(parseReference(q, SURAHS)).toBeNull();
  });
});

// Placeholder sentences, not Quran text.
const INDEX = indexAyahs([
  { surah: 1, ayah: 1, bengali: "এখানে নামায শব্দটি আছে", english: "a heart and a word" },
  { surah: 1, ayah: 2, bengali: "ধৈর্যশীল লোক", english: "the patient, and the word heart" },
  { surah: 2, ayah: 1, bengali: "যেভাবে ধৈর্য লেখা হয়", english: "patience in word" },
]);
const refs = (q: string) => searchAyahs(INDEX, q).results.map((r) => `${r.surah}:${r.ayah}`);

describe("searchAyahs", () => {
  it("finds the start of a word in either language, needing every word", () => {
    expect(refs("ধৈর্য")).toEqual(["1:2", "2:1"]);
    expect(refs("art")).toEqual([]);
    expect(refs("patien word")).toEqual(["1:2", "2:1"]);
    expect(refs("patience heart")).toEqual([]);
  });
  it("reads common Bengali spelling variants as one", () => {
    expect(refs("নামাজ")).toEqual(["1:1"]);
    expect(refs("জেভাবে")).toEqual(["2:1"]);
  });
  it("puts the exact phrase first", () => {
    expect(refs("word heart")).toEqual(["1:2", "1:1"]);
  });
  it("ignores a query that is too short or only marks", () => {
    expect(refs("a")).toEqual([]);
    expect(refs("()*")).toEqual([]);
  });
});

describe("highlight", () => {
  it("marks whole matching words and keeps the text as it is", () => {
    const text = "“নামায, ধৈর্যশীল।” নামাযে";
    const parts = highlight(text, "নামাজ");
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(["নামায", "নামাযে"]);
  });
});
