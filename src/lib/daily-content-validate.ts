// Checks a daily_content file before scripts/seed-daily-content.ts writes it (#33). These are mechanical checks
// that catch placeholder and templated text; they are not a review of the religious content (#34).

export interface DailyContentRow {
  day: number;
  ayahAr: string;
  ayahBn: string;
  ayahEn: string;
  ayahRef: string;
  hadithAr?: string | null;
  hadithBn: string;
  hadithEn: string;
  hadithRef: string;
  duaAr: string;
  duaBn: string;
  duaEn: string;
  duaContext?: string | null;
  dayTaskBn: string;
  dayTaskEn: string;
  /** Where the ayah, hadith and dua texts and translations were taken from (edition, translator, book). */
  sourceNote: string;
}

const REQUIRED: (keyof DailyContentRow)[] = [
  "ayahAr", "ayahBn", "ayahEn", "ayahRef",
  "hadithBn", "hadithEn", "hadithRef",
  "duaAr", "duaBn", "duaEn",
  "dayTaskBn", "dayTaskEn", "sourceNote",
];

// The old seed's templates: "Day 3: ..." / "দিন ৩: ..." (either digit set) stood in for translations.
const TEMPLATED = /^\s*(day\s*\d+|দিন\s*[0-9০-৯]+)\s*:/i;
const PLACEHOLDER = /lorem ipsum|placeholder|\bTODO\b|\bTBD\b/i;
// A hadith reference needs a number, not only the collection's name ("সহিহ মুসলিম").
const HAS_NUMBER = /[0-9০-৯]/;
const BISMILLAH = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ";

export function validateDailyContent(input: unknown): string[] {
  if (!Array.isArray(input)) return ["The file must hold a JSON array of 30 rows."];
  const problems: string[] = [];
  const days = new Set<number>();

  input.forEach((raw, i) => {
    const row = raw as Partial<DailyContentRow>;
    const at = `row ${i + 1}${typeof row.day === "number" ? ` (day ${row.day})` : ""}`;
    if (!Number.isInteger(row.day) || (row.day as number) < 1 || (row.day as number) > 30) {
      problems.push(`${at}: day must be a whole number from 1 to 30`);
    } else if (days.has(row.day as number)) {
      problems.push(`${at}: day ${row.day} appears twice`);
    } else {
      days.add(row.day as number);
    }

    for (const key of REQUIRED) {
      const v = row[key];
      if (typeof v !== "string" || v.trim() === "") {
        problems.push(`${at}: ${key} is missing`);
        continue;
      }
      if (TEMPLATED.test(v)) problems.push(`${at}: ${key} is templated text ("Day N: ..."), not a translation`);
      if (PLACEHOLDER.test(v)) problems.push(`${at}: ${key} looks like placeholder text`);
    }
    if (typeof row.hadithRef === "string" && row.hadithRef.trim() && !HAS_NUMBER.test(row.hadithRef)) {
      problems.push(`${at}: hadithRef needs the hadith number, not only the collection`);
    }
    if (typeof row.ayahRef === "string" && !HAS_NUMBER.test(row.ayahRef)) {
      problems.push(`${at}: ayahRef needs a surah and ayah number`);
    }
    if (row.ayahAr?.trim() === BISMILLAH && !/১\s*[:：]\s*১|\b1\s*:\s*1\b/.test(row.ayahRef ?? "")) {
      problems.push(`${at}: the Bismillah is labelled as ${row.ayahRef}; it is Al-Fatihah 1:1`);
    }
  });

  for (let d = 1; d <= 30; d++) if (!days.has(d)) problems.push(`day ${d} is missing`);

  // Thirty copies of one text is the old seed's shape, not 30 days of content.
  const ayahs = new Set(input.map((r) => (r as Partial<DailyContentRow>).ayahAr?.trim()).filter(Boolean));
  if (input.length >= 30 && ayahs.size < 10) {
    problems.push(`only ${ayahs.size} different ayah texts across ${input.length} days`);
  }
  return problems;
}
