/**
 * Seed daily_content rows (Day 1..30) from a reviewed, sourced content file.
 * Usage: npx tsx scripts/seed-daily-content.ts path/to/daily-content.json
 *
 * The script used to write generated placeholder text (the Bismillah labelled as 2:183, "Day N: ..." in place of
 * translations), and that is what production holds today (#33). It no longer carries any religious text of its own:
 * it only writes a file you give it, and only after every row passes the checks in `validateDailyContent`. Nothing
 * is written if any row fails. Passing these checks is not scholar approval (#34); the dailyContent feature flag
 * stays off until that review is done.
 */

import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";
import { validateDailyContent, type DailyContentRow } from "../src/lib/daily-content-validate";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env"), override: false });

const CHECKLIST_TEMPLATE = ["morningDhikr", "eveningDhikr", "istighfar", "charity", "goodDeeds", "durud"];

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npx tsx scripts/seed-daily-content.ts path/to/daily-content.json");
    console.error("There is no built-in content: every row must come from a reviewed, sourced file.");
    process.exit(1);
  }

  const rows = JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) as unknown;
  const problems = validateDailyContent(rows);
  if (problems.length > 0) {
    console.error(`❌ ${problems.length} problem(s) in ${file}; nothing was written:`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }

  const DB_URL = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!DB_URL) {
    console.error("No DATABASE_URL or DIRECT_URL found in environment");
    process.exit(1);
  }

  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const r of rows as DailyContentRow[]) {
      await client.query(
        `INSERT INTO daily_content (
          day, ayah_ar, ayah_bn, ayah_en, ayah_ref,
          hadith_ar, hadith_bn, hadith_en, hadith_ref,
          dua_ar, dua_bn, dua_en, dua_context,
          day_task_bn, day_task_en, checklist_template, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb, NOW())
        ON CONFLICT (day) DO UPDATE SET
          ayah_ar = EXCLUDED.ayah_ar, ayah_bn = EXCLUDED.ayah_bn, ayah_en = EXCLUDED.ayah_en,
          ayah_ref = EXCLUDED.ayah_ref, hadith_ar = EXCLUDED.hadith_ar, hadith_bn = EXCLUDED.hadith_bn,
          hadith_en = EXCLUDED.hadith_en, hadith_ref = EXCLUDED.hadith_ref, dua_ar = EXCLUDED.dua_ar,
          dua_bn = EXCLUDED.dua_bn, dua_en = EXCLUDED.dua_en, dua_context = EXCLUDED.dua_context,
          day_task_bn = EXCLUDED.day_task_bn, day_task_en = EXCLUDED.day_task_en,
          checklist_template = EXCLUDED.checklist_template, updated_at = NOW()`,
        [
          r.day, r.ayahAr, r.ayahBn, r.ayahEn, r.ayahRef,
          r.hadithAr ?? null, r.hadithBn, r.hadithEn, r.hadithRef,
          r.duaAr, r.duaBn, r.duaEn, r.duaContext ?? null,
          r.dayTaskBn, r.dayTaskEn, JSON.stringify(CHECKLIST_TEMPLATE),
        ],
      );
    }
    await client.query("COMMIT");
    console.log(`✅ daily_content: wrote ${(rows as DailyContentRow[]).length} rows from ${file}.`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("❌ Failed to seed daily_content:", err);
  process.exit(1);
});
