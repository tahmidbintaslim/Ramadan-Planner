/**
 * Build the daily_content rows (Day 1..30) from a plan of references and write them, or print them for review.
 *
 *   npx tsx scripts/seed-daily-content.ts content/daily-content.plan.json --review review.md
 *   npx tsx scripts/seed-daily-content.ts content/daily-content.plan.json --write
 *
 * The script used to write generated placeholder text (the Bismillah labelled as 2:183, "Day N: ..." in place of
 * translations), and that is what production held (#33). It carries no religious text of its own now. The plan
 * names an ayah ("2:183"), a hadith (collection and number) and a dua id for each day; the texts come from the app's
 * own data: quran_ayahs (Tanzil: Saheeh International and Muhiuddin Khan), the hadith table (eng-/ben- editions)
 * and the sourced duas (src/lib/duas.ts and the messages files).
 *
 * --review writes a Markdown sheet with every text, for the scholar (#34). It reads the database and writes nothing
 * to it. --write puts the rows in as 'pending' (migration 013), in one transaction and only after every row passes
 * validateDailyContent. It never approves anything: a pending row is not served, and approval happens in the app at
 * /admin/daily-content after the scholar's review. It fills missing days and replaces rows without a source note (the
 * old placeholders); a day someone has edited or seeded with a source is left alone.
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";
import { validateDailyContent, type DailyContentRow } from "../src/lib/daily-content-validate";
import { DUAS, type DuaId } from "../src/lib/duas";
import bnMessages from "../src/messages/bn.json";
import enMessages from "../src/messages/en.json";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: false });

const CHECKLIST_TEMPLATE = ["morningDhikr", "eveningDhikr", "istighfar", "charity", "goodDeeds", "durud"];

type Collection = "bukhari" | "muslim" | "abudawud" | "tirmidhi" | "nasai" | "ibnmajah" | "malik" | "nawawi";

interface PlanDay {
  day: number;
  ayah: string;
  hadith: { collection: Collection; number: number };
  dua: DuaId;
  dayTaskBn: string;
  dayTaskEn: string;
}

interface Plan {
  reviewStatus: "draft" | "approved";
  days: PlanDay[];
}

const COLLECTION_NAMES: Record<Collection, { bn: string; en: string }> = {
  bukhari: { bn: "সহিহ বুখারী", en: "Sahih al-Bukhari" },
  muslim: { bn: "সহিহ মুসলিম", en: "Sahih Muslim" },
  abudawud: { bn: "সুনান আবু দাউদ", en: "Sunan Abi Dawud" },
  tirmidhi: { bn: "জামে আত-তিরমিজি", en: "Jami at-Tirmidhi" },
  nasai: { bn: "সুনান আন-নাসাঈ", en: "Sunan an-Nasai" },
  ibnmajah: { bn: "সুনান ইবনে মাজাহ", en: "Sunan Ibn Majah" },
  malik: { bn: "মুয়াত্তা মালিক", en: "Muwatta Malik" },
  nawawi: { bn: "আন-নববীর চল্লিশ হাদিস", en: "An-Nawawi's Forty" },
};

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnNum = (s: string | number) => String(s).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);

type DuaMessages = Record<DuaId, { meaning: string; reference: string; when: string }>;
const bnDuas = (bnMessages as unknown as { duas: { items: DuaMessages } }).duas.items;
const enDuas = (enMessages as unknown as { duas: { items: DuaMessages } }).duas.items;

function parseAyah(ref: string): [number, number] {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(ref);
  if (!m) throw new Error(`ayah "${ref}" is not surah:ayah`);
  return [Number(m[1]), Number(m[2])];
}

async function buildRows(client: Client, plan: Plan): Promise<DailyContentRow[]> {
  const rows: DailyContentRow[] = [];
  for (const d of plan.days) {
    const [surah, ayah] = parseAyah(d.ayah);
    const q = await client.query(
      "SELECT text_arabic, text_english, text_bengali FROM quran_ayahs WHERE surah_no = $1 AND ayah_no = $2",
      [surah, ayah],
    );
    if (q.rowCount !== 1) throw new Error(`day ${d.day}: ayah ${d.ayah} not found in quran_ayahs`);

    const { collection, number } = d.hadith;
    const h = await client.query(
      `SELECT e.text AS en, b.text AS bn, e.reference->>'book' AS book
         FROM hadith e JOIN hadith b ON b.edition_name = $2 AND b.hadith_no = e.hadith_no
        WHERE e.edition_name = $1 AND e.hadith_no = $3`,
      [`eng-${collection}`, `ben-${collection}`, number],
    );
    if (h.rowCount !== 1) throw new Error(`day ${d.day}: hadith ${collection} ${number} not found in both languages`);
    const book = h.rows[0].book as string | null;
    const names = COLLECTION_NAMES[collection];

    const dua = DUAS.find((x) => x.id === d.dua);
    if (!dua) throw new Error(`day ${d.day}: unknown dua ${d.dua}`);

    rows.push({
      day: d.day,
      ayahAr: q.rows[0].text_arabic,
      ayahBn: q.rows[0].text_bengali,
      ayahEn: q.rows[0].text_english,
      ayahRef: `আল-কুরআন ${bnNum(surah)}:${bnNum(ayah)}`,
      hadithAr: null,
      hadithBn: h.rows[0].bn,
      hadithEn: h.rows[0].en,
      hadithRef: book
        ? `${names.bn}, অধ্যায় ${bnNum(book)}, হাদিস ${bnNum(number)}`
        : `${names.bn}, হাদিস ${bnNum(number)}`,
      duaAr: dua.arabic,
      duaBn: bnDuas[d.dua].meaning,
      duaEn: enDuas[d.dua].meaning,
      duaContext: `${bnDuas[d.dua].when} · ${bnDuas[d.dua].reference}`,
      dayTaskBn: d.dayTaskBn,
      dayTaskEn: d.dayTaskEn,
      sourceNote:
        `Ayah ${d.ayah}: Tanzil (Saheeh International; Muhiuddin Khan). ` +
        `Hadith: ${names.en}${book ? ` book ${book}` : ""}, hadith ${number}, from the app's hadith table (in-book number). ` +
        `Dua: ${enDuas[d.dua].reference.replace(/^Source:\s*/, "")}.`,
    });
  }
  return rows;
}

function reviewSheet(plan: Plan, rows: DailyContentRow[], problems: string[]): string {
  const out = [
    "# Ramadan Planner daily content: scholar review",
    "",
    `Status: ${plan.reviewStatus}. Generated ${new Date().toISOString().slice(0, 10)} from content/daily-content.plan.json.`,
    "Every text below is read from the app's own data; nothing here was written for this sheet.",
    "Hadith numbers are the in-book numbers in the app's hadith table. Please confirm the canonical numbers,",
    "the grading, and that each hadith fits its day. The Arabic of the iftar dua is still marked for review in the app.",
    "",
  ];
  if (problems.length) out.push("## Automatic checks", "", ...problems.map((p) => `- ${p}`), "");
  for (const r of rows) {
    out.push(
      `## Day ${r.day}`,
      "",
      `**Ayah, ${r.ayahRef}**`,
      "",
      `> ${r.ayahAr}`,
      "",
      r.ayahBn,
      "",
      r.ayahEn,
      "",
      `**Hadith, ${r.hadithRef}**`,
      "",
      r.hadithBn,
      "",
      r.hadithEn,
      "",
      `**Dua** (${r.duaContext})`,
      "",
      `> ${r.duaAr}`,
      "",
      `${r.duaBn} / ${r.duaEn}`,
      "",
      `**Task:** ${r.dayTaskBn} / ${r.dayTaskEn}`,
      "",
    );
  }
  return out.join("\n");
}

async function main() {
  const [file, mode, out] = process.argv.slice(2);
  if (!file || (mode !== "--review" && mode !== "--write") || (mode === "--review" && !out)) {
    console.error("Usage: npx tsx scripts/seed-daily-content.ts <plan.json> --review <out.md> | --write");
    process.exit(1);
  }
  const plan = JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) as Plan;

  const DB_URL = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!DB_URL) {
    console.error("No DATABASE_URL or DIRECT_URL found in environment");
    process.exit(1);
  }
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    const rows = await buildRows(client, plan);
    const problems = validateDailyContent(rows);

    if (mode === "--review") {
      fs.writeFileSync(path.resolve(out), reviewSheet(plan, rows, problems));
      console.log(`✅ Review sheet written to ${out}${problems.length ? ` (${problems.length} check(s) failed)` : ""}.`);
      return;
    }

    if (problems.length > 0) {
      console.error(`❌ ${problems.length} problem(s); nothing was written:`);
      for (const p of problems) console.error(`  - ${p}`);
      process.exit(1);
    }
    const skipped: number[] = [];
    await client.query("BEGIN");
    try {
      for (const r of rows) {
        const res = await client.query(
          `INSERT INTO daily_content (
            day, ayah_ar, ayah_bn, ayah_en, ayah_ref,
            hadith_ar, hadith_bn, hadith_en, hadith_ref,
            dua_ar, dua_bn, dua_en, dua_context,
            day_task_bn, day_task_en, checklist_template, source_note, review_status, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, $17, 'pending', NOW())
          ON CONFLICT (day) DO UPDATE SET
            ayah_ar = EXCLUDED.ayah_ar, ayah_bn = EXCLUDED.ayah_bn, ayah_en = EXCLUDED.ayah_en,
            ayah_ref = EXCLUDED.ayah_ref, hadith_ar = EXCLUDED.hadith_ar, hadith_bn = EXCLUDED.hadith_bn,
            hadith_en = EXCLUDED.hadith_en, hadith_ref = EXCLUDED.hadith_ref, dua_ar = EXCLUDED.dua_ar,
            dua_bn = EXCLUDED.dua_bn, dua_en = EXCLUDED.dua_en, dua_context = EXCLUDED.dua_context,
            day_task_bn = EXCLUDED.day_task_bn, day_task_en = EXCLUDED.day_task_en,
            checklist_template = EXCLUDED.checklist_template, source_note = EXCLUDED.source_note,
            review_status = 'pending', reviewed_by = NULL, reviewed_at = NULL, updated_at = NOW()
          WHERE daily_content.source_note IS NULL AND daily_content.review_status <> 'approved'`,
          [
            r.day, r.ayahAr, r.ayahBn, r.ayahEn, r.ayahRef,
            r.hadithAr ?? null, r.hadithBn, r.hadithEn, r.hadithRef,
            r.duaAr, r.duaBn, r.duaEn, r.duaContext ?? null,
            r.dayTaskBn, r.dayTaskEn, JSON.stringify(CHECKLIST_TEMPLATE), r.sourceNote,
          ],
        );
        if (res.rowCount === 0) skipped.push(r.day);
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    }
    console.log(`✅ daily_content: wrote ${rows.length - skipped.length} pending rows. Review them at /admin/daily-content.`);
    if (skipped.length) console.log(`   Left alone (already edited or sourced): day ${skipped.join(", ")}.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("❌ Failed:", err);
  process.exit(1);
});
