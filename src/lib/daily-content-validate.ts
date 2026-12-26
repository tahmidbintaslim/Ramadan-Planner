// Checks daily_content texts before scripts/seed-daily-content.ts writes them and before an admin approves a day
// (src/server/daily-content-admin-impl.ts, #33). These are mechanical checks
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
const SURAH_AYAH = /[0-9০-৯]\s*[:：]\s*[0-9০-৯]/;
const FATIHAH_1 = /(?<![0-9০-৯])[1১]\s*[:：]\s*[1১](?![0-9০-৯])/;
const BISMILLAH = "بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ";

export type DailyContentIssueCode =
  | "missing"
  | "templated"
  | "placeholder"
  | "needsHadithNumber"
  | "needsAyahNumber"
  | "bismillahLabel";
export interface DailyContentIssue {
  field: keyof DailyContentRow;
  code: DailyContentIssueCode;
}

/** The checks on one day's texts. The admin screen approves a day only when this is empty. */
export function dailyContentIssues(row: Partial<Record<keyof DailyContentRow, unknown>>): DailyContentIssue[] {
  const issues: DailyContentIssue[] = [];
  const text = (key: keyof DailyContentRow) => (typeof row[key] === "string" ? (row[key] as string).trim() : "");

  for (const field of REQUIRED) {
    const v = text(field);
    if (!v) issues.push({ field, code: "missing" });
    if (TEMPLATED.test(v)) issues.push({ field, code: "templated" });
    if (PLACEHOLDER.test(v)) issues.push({ field, code: "placeholder" });
  }
  if (text("hadithRef") && !HAS_NUMBER.test(text("hadithRef"))) issues.push({ field: "hadithRef", code: "needsHadithNumber" });
  if (text("ayahRef") && !SURAH_AYAH.test(text("ayahRef"))) issues.push({ field: "ayahRef", code: "needsAyahNumber" });
  if (text("ayahAr") === BISMILLAH && !FATIHAH_1.test(text("ayahRef"))) issues.push({ field: "ayahRef", code: "bismillahLabel" });
  return issues;
}

const ISSUE_TEXT: Record<DailyContentIssueCode, (field: string) => string> = {
  missing: (f) => `${f} is missing`,
  templated: (f) => `${f} is templated text ("Day N: ..."), not a translation`,
  placeholder: (f) => `${f} looks like placeholder text`,
  needsHadithNumber: (f) => `${f} needs the hadith number, not only the collection`,
  needsAyahNumber: (f) => `${f} needs a surah and ayah number`,
  bismillahLabel: () => "the Bismillah is labelled as another ayah; it is Al-Fatihah 1:1",
};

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
    for (const { field, code } of dailyContentIssues(row)) problems.push(`${at}: ${ISSUE_TEXT[code](field)}`);
  });

  for (let d = 1; d <= 30; d++) if (!days.has(d)) problems.push(`day ${d} is missing`);

  // Thirty copies of one text is the old seed's shape, not 30 days of content.
  const ayahs = new Set(input.map((r) => (r as Partial<DailyContentRow>).ayahAr?.trim()).filter(Boolean));
  if (input.length >= 30 && ayahs.size < 10) {
    problems.push(`only ${ayahs.size} different ayah texts across ${input.length} days`);
  }
  return problems;
}
