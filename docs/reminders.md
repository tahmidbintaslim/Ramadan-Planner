# Reminders

## Implemented

- Reminder rules CRUD (type, label, offset, channels, enabled)
- Calendar channel via the private ICS feed
- Google Calendar OAuth sync (connect/sync/disconnect)
- Push subscription endpoint (`POST /api/push/subscribe`)
- Push dispatch endpoint (`GET /api/push/dispatch` for schedulers, `POST` for manual calls)
- Push delivery dedupe via `push_delivery_logs`

## How push dispatch works

1. A scheduler calls `GET /api/push/dispatch` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`.
2. For each user with a push subscription and an enabled rule on the `push` channel, the route gets that day's prayer times for the user's saved location and time zone.
3. A rule's time is its base time (sehri, iftar, a prayer, Isha for Taraweeh, or 03:00 for Tahajjud) plus its offset, in the user's local time. `custom` rules have no base time and are never pushed.
4. A rule is due when that time fell in the last 10 minutes (`DUE_WINDOW_MS` in `src/lib/push-schedule.ts`: the 5-minute interval plus 5 minutes of grace for late scheduler runs). A reminder that no run sees inside that window is never sent. Times just before local midnight are matched by a run just after it, computed from that earlier date's prayer times so both runs agree on the scheduled time.
5. Each send is recorded in `push_delivery_logs`; its unique (subscription, rule, scheduled time) index stops overlapping runs from sending twice. Subscriptions that the push service reports as gone (404/410) are deleted.

The schedule math is unit-tested in `src/lib/push-schedule.test.ts`.

## Push setup

Environment variables on the deployment:

- `VITE_VAPID_PUBLIC_KEY` (the server also reads the deprecated `NEXT_PUBLIC_VAPID_PUBLIC_KEY`), `VAPID_PRIVATE_KEY`: generate once with `npm run vapid:generate -- --subject=mailto:you@example.com` and keep them; new keys invalidate existing subscriptions. Vite inlines `VITE_*` values at build time, so redeploy after setting or changing the public key
- `VAPID_SUBJECT` (e.g. `mailto:admin@example.com`)
- `CRON_SECRET`: required by `GET /api/push/dispatch`
- `PUSH_DISPATCH_SECRET` (optional): accepted by `POST` as the `x-cron-secret` header or a Bearer token; falls back to `CRON_SECRET`

Scheduler:

- **Production scheduler (live since 2026-11-09):** Supabase `pg_cron` job `push-dispatch-every-5-min` calls `GET /api/push/dispatch` every 5 minutes through `pg_net`, with `Authorization: Bearer` read from the vault secret `cron_secret` (same value as the Vercel `CRON_SECRET`, production + preview). See `supabase/migrations/010_*` and `011_*`. Check runs with `select status_code, content, created from net._http_response order by created desc limit 5;`.
- **Guests** have no server push: while the app is open in a browser that allowed notifications, `useGuestLocalReminders` (in the app shell) shows today's rules as browser notifications; the Reminders page asks guests to create an account for reminders while the app is closed.
- **iPhone app**: no push. The phone schedules the same rules itself, for guests and signed-in people, also while the app is closed (`src/components/reminders/native-reminders.tsx`; limits in `docs/apps.md`).
- `.github/workflows/reminders-cron.yml` asks for a run every 5 minutes, but GitHub schedules are best effort: on this repository the 19 scheduled runs between 23 and 26 October 2026 started 2 to 5.5 hours apart, so it would send only a few percent of reminders on its own. It can run alongside a real scheduler (the delivery log stops double sends) once you add the repository secrets `PUSH_DISPATCH_URL` (full URL of `/api/push/dispatch`) and `CRON_SECRET`; without them the job exits without calling the app. GitHub also disables schedules after 60 days without repository activity.
- `vercel.json` also schedules a daily call at 00:00 UTC; on the Hobby plan Vercel crons cannot run more often. Vercel sends `CRON_SECRET` automatically when it is set.

Check it by hand:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/push/dispatch
# {"ok":true,"checked":0,"delivered":0,"skippedUsers":0}
```

## Known blocker

In this repo's schema, `push_delivery_logs.user_id` references `auth.users` (Supabase Auth), not `user_profiles`. Clerk users are never in `auth.users`, so if the live database matches, the delivery log insert fails and dispatch answers 503 without sending. Point that foreign key at `user_profiles(id)` to unblock push.

## Timezone

All schedules are computed in the user's time zone and are DST-safe (`date-fns-tz`).
