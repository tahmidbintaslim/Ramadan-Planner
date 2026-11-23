import { describe, expect, it } from "vitest";
import { translationsFor } from "./quran-reader";

const ayah = { textBengali: "বাংলা", textEnglish: "English" };

describe("translationsFor", () => {
  it("shows only the UI language by default", () => {
    expect(translationsFor(ayah, true, false)).toEqual([["bn", "বাংলা"]]);
    expect(translationsFor(ayah, false, false)).toEqual([["en", "English"]]);
  });
  it("shows both, UI language first, when asked", () => {
    expect(translationsFor(ayah, false, true)).toEqual([["en", "English"], ["bn", "বাংলা"]]);
  });
  it("falls back to the other language when the UI one is missing", () => {
    expect(translationsFor({ textBengali: "", textEnglish: "English" }, true, false)).toEqual([["en", "English"]]);
  });
});
