# Content Management

## Daily Content (Day 1–30)

Each day includes:

- Ayah (Arabic + Bengali translation + reference)
- Hadith (Bengali + reference)
- Dua (Arabic + Bengali + context)
- Day task/challenge
- Checklist template

## Sources

- As-Sunnah Foundation Ramadan Planner PDF (primary)
- Verified Quran/Hadith references

## Governance

- `scripts/seed-daily-content.ts --write` fills the 30 days from the app's sourced data as `pending` rows. It never
  approves, and never replaces a day that already has a source note
- An admin reviews them at `/admin/daily-content`: edit, approve or retire. The app records who and when. A day with a
  missing text, an incomplete reference or no source cannot be approved
- Approve only after a qualified scholar has checked the texts, translations and references
- Any edit makes the day pending again. Only approved days are served, and only while the `dailyContent` flag in
  `src/config/features.ts` is on
