-- Push delivery log and admin list: link user_id to user_profiles. Both pointed at auth.users, where Clerk users never
-- are, so every insert failed: no push reminder was ever sent, and no admin could be added.
--
-- NOT applied yet: needs the founder's OK. After 016. Safe to run again. Both live tables were empty on 29 December 2026.
-- To undo: the same statements with auth.users(id).

begin;

alter table public.push_delivery_logs drop constraint if exists push_delivery_logs_user_id_fkey;
alter table public.push_delivery_logs add constraint push_delivery_logs_user_id_fkey
  foreign key (user_id) references public.user_profiles(id) on delete cascade;

alter table public.admin_users drop constraint if exists admin_users_user_id_fkey;
alter table public.admin_users add constraint admin_users_user_id_fkey
  foreign key (user_id) references public.user_profiles(id) on delete cascade;

commit;
