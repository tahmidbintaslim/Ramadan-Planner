-- Ramadan Planner: only approved daily texts are readable through the Supabase Data API (#33). The app itself reads the
-- table on the server (Prisma) and already serves approved rows only.
--
-- NOT applied yet: it changes access rules, so it needs the founder's OK. After 013. Safe to run again.

begin;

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
