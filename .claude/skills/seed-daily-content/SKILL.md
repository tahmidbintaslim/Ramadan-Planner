---
name: seed-daily-content
description: Fill and review the Day 1-30 Ramadan texts (ayah, hadith, dua, task) from sourced data, as pending rows a scholar approves.
---

# Skill Instructions

Never write, translate or reword an ayah, hadith or dua. The table, seed script and review screen already exist.

1. Change references only, in `content/daily-content.plan.json`: ayah as `surah:ayah`, hadith as collection and number, dua id.
2. Make the scholar's sheet: `npx tsx scripts/seed-daily-content.ts content/daily-content.plan.json --review <out.md>`
   (reads the database, writes nothing to it).
3. `--write` inserts `pending` rows only, and leaves days that already have a source note alone. On production it needs the
   founder's OK.
4. A qualified scholar checks the texts, translations and references. An admin then approves each day at
   `/admin/daily-content`. Never approve on a scholar's behalf.
5. Only approved days are served, and only while `dailyContent` is on in `src/config/features.ts`.
6. Checks live in `src/lib/daily-content-validate.ts`; rules in `docs/content.md`.
