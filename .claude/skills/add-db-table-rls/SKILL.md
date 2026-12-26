---
name: add-db-table-rls
description: Create or change a database table with a re-runnable SQL migration, row-level security, the Prisma model and safe access.
---

# Skill Instructions

The app reaches Postgres through Prisma as the table owner, so RLS does not protect one user from another: the code does.
RLS closes the Supabase Data API. Users come from Clerk, so `auth.uid()` never matches anyone; write no policy with it.

1. Add the next numbered file in `supabase/migrations/`. Never edit a migration that is on `main`.
2. Make it non-destructive and safe to run twice (`if not exists`, `drop policy if exists`), in one transaction.
3. Enable RLS. User and internal tables get no policy and no grant for `anon` or `authenticated`. Public reference tables
   get a read-only policy limited to what visitors may see (see `006_enable_rls.sql` and `013_daily_content_review.sql`).
4. Point user keys at `user_profiles(id)`, not `auth.users`. Index the common queries (user_id with date).
5. Update `prisma/schema.prisma` by hand and run `npx prisma generate`. Do not run `npm run db:push` on production.
6. Scope every query to `getAppAuthUser()`'s id. Add user tables to the export and deletion in `src/server/account-impl.ts`.
7. Try the migration twice on a throwaway Postgres. Production is changed only with the founder's OK, so say in the pull
   request whether the migration or the code goes first.
8. Update `docs/db.md`. Run `npm run lint` and `npm test`.
