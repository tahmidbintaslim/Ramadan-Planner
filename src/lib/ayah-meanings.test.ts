import { describe, expect, it } from "vitest";
import texts from "./ayah-meanings.json";
import { bengaliMeaning } from "./ayah-meanings";
import { indexAyahs, searchAyahs } from "./quran-search";
import { BENGALI_WITHHELD, QURANENC_CREDIT } from "./quran-text";

const DAMAGED = "যা 2480; তা";

describe("bengaliMeaning", () => {
  it("keeps the note until a scholar has approved the texts", () => {
    expect(bengaliMeaning(DAMAGED, 2, 230, false)).toBe(BENGALI_WITHHELD);
  });
  it("then shows the published text unchanged, with its translator", () => {
    expect(bengaliMeaning(DAMAGED, 2, 230, true)).toBe(texts["2:230"] + QURANENC_CREDIT);
  });
  it("never replaces a sound text, nor invents a missing one", () => {
    expect(bengaliMeaning("একটি বাক্য", 2, 230, true)).toBe("একটি বাক্য");
    expect(bengaliMeaning(DAMAGED, 1, 1, true)).toBe(BENGALI_WITHHELD);
  });
  it("does not let the translator's name match a search for Zakariya", () => {
    const index = indexAyahs([{ surah: 1, ayah: 1, bengali: `একটি বাক্য${QURANENC_CREDIT}`, english: "word" }]);
    expect(searchAyahs(index, "যাকারিয়া").total).toBe(0);
    expect(searchAyahs(index, "বাক্য").total).toBe(1);
  });
  it("has all 44 texts", () => {
    expect(Object.values(texts).filter(Boolean)).toHaveLength(44);
  });
});
