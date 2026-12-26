-- Ramadan Planner: review status for the daily texts (#33).
--
-- Every ayah, hadith and dua row starts as 'pending' and the app serves only 'approved' rows. The placeholder rows
-- already in production become pending: hidden, not deleted, so they stay as the audit trail.
--
-- Applied to production on 25 December 2026. It changes no text and deletes nothing. Running it again keeps every
-- review decision made since. One transaction. Who may read the table changes in 014.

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

commit;
