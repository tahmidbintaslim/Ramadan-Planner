import { describe, expect, it } from "vitest";
import { dailyContentIssues, validateDailyContent, type DailyContentRow } from "./daily-content-validate";

const AR = ["ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ"];

function row(day: number, over: Partial<DailyContentRow> = {}): DailyContentRow {
  return {
    day,
    ayahAr: `${AR[0]} ${day}`,
    ayahBn: "সমস্ত প্রশংসা আল্লাহর, যিনি সকল সৃষ্টির প্রতিপালক।",
    ayahEn: "All praise is for Allah, Lord of all worlds.",
    ayahRef: "সূরা আল-ফাতিহা ১:২",
    hadithBn: "হাদিসের অনুবাদ",
    hadithEn: "Hadith translation",
    hadithRef: "সহিহ বুখারী ৩৮",
    duaAr: "اللَّهُمَّ",
    duaBn: "হে আল্লাহ",
    duaEn: "O Allah",
    dayTaskBn: "আজ কুরআন পড়ুন।",
    dayTaskEn: "Read Quran today.",
    sourceNote: "Test edition",
    ...over,
  };
}
const full = () => Array.from({ length: 30 }, (_, i) => row(i + 1));

describe("validateDailyContent", () => {
  it("accepts 30 complete, sourced rows", () => {
    expect(validateDailyContent(full())).toEqual([]);
  });

  it("rejects the old seed's placeholder rows", () => {
    const old = Array.from({ length: 30 }, (_, i) =>
      row(i + 1, {
        ayahAr: "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ",
        ayahRef: "সূরা আল-বাকারা ২:১৮৩",
        ayahBn: `দিন ${i + 1}: আল্লাহর নামে শুরু করুন এবং নিয়ত ঠিক রাখুন।`,
        ayahEn: `Day ${i + 1}: Begin in the name of Allah and renew your intention.`,
        hadithRef: "সহিহ মুসলিম",
      }),
    );
    const problems = validateDailyContent(old).join("\n");
    expect(problems).toMatch(/templated text/);
    expect(problems).toMatch(/Bismillah is labelled/);
    expect(problems).toMatch(/hadithRef needs the hadith number/);
    expect(problems).toMatch(/different ayah texts/);
  });

  it("requires a source note and every day from 1 to 30", () => {
    const rows = full().slice(1);
    rows[0] = { ...rows[0], sourceNote: " " };
    const problems = validateDailyContent(rows).join("\n");
    expect(problems).toMatch(/sourceNote is missing/);
    expect(problems).toMatch(/day 1 is missing/);
  });

  it("rejects a file that is not an array", () => {
    expect(validateDailyContent({})).toHaveLength(1);
  });

  it("checks one day on its own, naming the field and the reason", () => {
    expect(dailyContentIssues(row(4))).toEqual([]);
    expect(dailyContentIssues(row(4, { ayahRef: "সূরা আল-বাকারা ২", hadithRef: "সহিহ মুসলিম", sourceNote: "" }))).toEqual([
      { field: "sourceNote", code: "missing" },
      { field: "hadithRef", code: "needsHadithNumber" },
      { field: "ayahRef", code: "needsAyahNumber" },
    ]);
    const bismillah = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ";
    expect(dailyContentIssues(row(4, { ayahAr: bismillah, ayahRef: "২১:১০" }))).toEqual([{ field: "ayahRef", code: "bismillahLabel" }]);
    expect(dailyContentIssues(row(4, { ayahAr: bismillah, ayahRef: "সূরা আল-ফাতিহা ১:১" }))).toEqual([]);
  });
});
