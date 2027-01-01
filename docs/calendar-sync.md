# Calendar Sync

## ICS Sync (Implemented)

- Generate a private ICS link on the Reminders page.
- Feed URL format: `/api/calendar/ics/:secret`
- Only the SHA-256 of the secret is stored (`calendar_links.ics_secret_hash`, migration `008_ics_secret_hash.sql`). The link is shown once, when generated; the Reminders page then reports it as active. To see a link again, revoke it and generate a new one.
- Legacy rows that still hold a plaintext `ics_secret` keep working: the feed matches the hash or the plaintext and rewrites the row to the hash on first use.
- Revoke clears the secret, so new requests for the old link fail at once: responses are `Cache-Control: private, no-store` (never CDN-cached).

## Google Calendar OAuth Sync (Implemented)

Routes:

- `GET /api/calendar/google/connect`
- `GET /api/calendar/google/callback`

Reminders page actions:

- Connect Google Calendar
- Sync reminder events now
- Disconnect Google Calendar

Sync behavior:

- Events are synced from enabled reminder rules with `calendar` channel.
- Stale managed events are removed on subsequent sync.

## Required Environment Variables

- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `APP_URL` (recommended in production; the deprecated `NEXT_PUBLIC_APP_URL` is still read as a fallback)
- `CALENDAR_TOKENS_ENCRYPTION_KEY` (32-byte key in base64 or 64-char hex)

## Google Cloud OAuth Setup

Authorized redirect URI:

- `https://yourdomain.com/api/calendar/google/callback`

Local development:

- `http://localhost:3000/api/calendar/google/callback`
