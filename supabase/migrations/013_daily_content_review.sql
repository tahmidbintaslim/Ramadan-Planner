-- Ramadan Planner: review status for the daily texts (#33).
--
-- Every ayah, hadith and dua row starts as 'pending' and the app serves only 'approved' rows. The placeholder rows
-- already in production become pending: hidden, not deleted, so they stay as the audit trail.
--
-- Not applied automatically: review, then run it once (Supabase SQL editor or psql as postgres). It changes no text
-- and deletes nothing. Running it again keeps every review decision made since. One transaction.

begin;

alter table public.daily_content
  add column if not exists review_status text not null default 'pending',
  -- The admin's app user id (user_profiles.id), kept after that account is deleted; so no foreign key.
  add column if not exists reviewed_by   uuid,
  add column if not exists reviewed_at   timestamptz,
  -- Where the texts and translations were taken from (edition, translator, book).
  add column if not exists source_note   text;

alter table public.daily_content drop constraint if exists daily_content_review_status_check;
alter table public.daily_content add constraint daily_content_review_status_check
  check (review_status in ('pending', 'approved', 'retired'));

-- An approved row always says who approved it and when.
alter table public.daily_content drop constraint if exists daily_content_approved_has_reviewer_check;
alter table public.daily_content add constraint daily_content_approved_has_reviewer_check
  check (review_status <> 'approved' or (reviewed_by is not null and reviewed_at is not null));

-- The Data API roles may read approved rows only (006 let them read every row), and never who reviewed them.
alter table public.daily_content enable row level security;

drop policy if exists "Anyone can read daily content" on public.daily_content;
drop policy if exists "Public read daily content" on public.daily_content;
create policy "Public read daily content" on public.daily_content
  for select to anon, authenticated using (review_status = 'approved');

revoke all on public.daily_content from anon, authenticated;
grant select (
  id, day, ayah_ar, ayah_bn, ayah_en, ayah_ref, hadith_ar, hadith_bn, hadith_en, hadith_ref,
  dua_ar, dua_bn, dua_en, dua_context, day_task_bn, day_task_en, checklist_template,
  created_at, updated_at, review_status, source_note
) on public.daily_content to anon, authenticated;

commit;
