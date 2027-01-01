import { describe, expect, it } from "vitest";
import { quranUrl } from "./quran-url";

describe("quranUrl", () => {
  it("opens the ayah a reference names, in the reader's language", () => {
    expect(quranUrl("2:185", "en")).toBe("https://quran.com/2/185");
    expect(quranUrl("সূরা ফাতিহা ১:১", "bn")).toBe("https://quran.com/bn/1/1");
    expect(quranUrl("1:6-7", "bn")).toBe("https://quran.com/bn/1/6-7");
    expect(quranUrl("২:২৮৫–২৮৬", "en")).toBe("https://quran.com/2/285-286");
  });
  it("gives nothing when no ayah is named", () => {
    for (const ref of ["", "সূরা ফাতিহা", "115:1", "0:1", "2357", "1234:5"]) expect(quranUrl(ref, "bn"), ref).toBeNull();
  });
});
