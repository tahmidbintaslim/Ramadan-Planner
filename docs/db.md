# Database Documentation

PostgreSQL hosted on Supabase. `prisma/schema.prisma` was introspected from the live database. User-owned tables are protected by application code, not RLS: the app connects with full access (Prisma, and supabase-js with the service role key), and every query filters by the signed-in user's ID.

Known schema gap: `supabase/migrations` 001 and 003 still point `user_id` foreign keys at Supabase's `auth.users`, which Clerk users are never added to. A fresh database built from them needs those keys pointed at `user_profiles(id)`. On the live database only `admin_users` and `push_delivery_logs` had this problem; migration 017 fixes both.

## Tables

### daily_content (shared, cacheable)

- id, day (1–30)
- ayah_ar, ayah_bn, ayah_en, ayah_ref
- hadith_ar, hadith_bn, hadith_en, hadith_ref
- dua_ar, dua_bn, dua_en, dua_context
- day_task_bn, day_task_en
- checklist_template (jsonb)
- review_status (pending / approved / retired, default pending), reviewed_by (app user id), reviewed_at, source_note
  (migration 013). Only approved rows are served, by the app and by the RLS policy (migration 014)

### user_profiles (owner only, scoped in code)

- id: UUID derived from the Clerk user ID (`src/lib/auth/server.ts`)
- display_name, locale (bn/en), timezone, latitude, longitude, location_label
- created_at, updated_at

### daily_logs (owner only, scoped in code)

- id, user_id, day, log_date
- prayers (jsonb), quran_para, quran_surah, quran_ayah, quran_pages
- checklist (jsonb), journal_text, my_dua, day_task_done
- created_at, updated_at
- unique (user_id, day)

### reminder_rules (owner only, scoped in code)

- id, user_id
- type (sehri/iftar/fajr/dhuhr/asr/maghrib/isha/taraweeh/tahajjud/custom)
- label, offset_minutes, channels (jsonb: push, calendar), enabled
- created_at, updated_at

### push_subscriptions (owner only, scoped in code)

- id, user_id, endpoint, keys (jsonb)
- created_at

### push_delivery_logs (written by /api/push/dispatch)

- id, user_id, subscription_id, rule_id, trigger_type, scheduled_for, sent_at
- unique (subscription_id, rule_id, scheduled_for) prevents duplicate sends

### calendar_links (owner only, scoped in code)

- id, user_id
- google_tokens (AES-256-GCM encrypted jsonb)
- ics_secret_hash (unique; hex SHA-256 of the ICS feed secret, migration 008), ics_secret (deprecated legacy plaintext, NULL for rows the app writes)
- created_at, updated_at

### ramadan_dates (public read, admin managed; migration 016)

- country_code, hijri_year (primary key), start_date (roza 1), start_confirmed, total_days (29, 30 or null until the end is confirmed)
- updated_by, updated_at (not readable through the Data API)
- Entered at `/admin/ramadan`, read through `src/server/moon-decisions.ts`. No table or no row: the calculated calendar, shown as expected
- `daily_logs.log_date` says which roza a log is; `day` is only its place in the unique key, so a moved start relabels nothing

### announcements (admin managed)

- id, title_bn, title_en, body_bn, body_en
- start_at, end_at, created_at
