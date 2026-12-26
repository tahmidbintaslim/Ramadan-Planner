import { describe, expect, it } from "vitest";
import { indexAyahs, searchAyahs } from "./quran-search";
import { BENGALI_WITHHELD, shownBengali } from "./quran-text";

describe("shownBengali", () => {
  // Fragments of the publisher's damaged file (2:230, 3:97, 3:33), not whole translations.
  it.each(["কতৃꦣ2453; নির্ধারিত", "যা 2480; তা", "এবং ͠ তাদের"])("withholds a damaged text: %s", (text) => {
    expect(shownBengali(text)).toBe(BENGALI_WITHHELD);
  });
  it.each(["", "এখানে “একটি” বাক্য—আছে।", "সে (তৃতীয়বার) বলল: হ্যাঁ, ৩০ দিন।", "a-b c\u200cd ‘e’…"])("leaves a sound text alone: %j", (text) => {
    expect(shownBengali(text)).toBe(text);
  });
  it("is not found by a search for its own words", () => {
    const index = indexAyahs([{ surah: 1, ayah: 1, bengali: BENGALI_WITHHELD, english: "word" }]);
    expect(searchAyahs(index, "অনুবাদ").total).toBe(0);
    expect(searchAyahs(index, "word").total).toBe(1);
  });
});
