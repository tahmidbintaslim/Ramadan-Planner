# Handover: Ramadan Planner (রমজান প্ল্যানার)

State of the project on 24 December 2026, for whoever picks it up next. Ramadan 1448 starts around 9 February 2027.
Everything below is in this repository; nothing lives only on a laptop except the Android upload key (see Secrets).

## What it is

A free, Bengali-first Ramadan companion: sehri, iftar and prayer times for every Bangladesh district and cities
worldwide, a 30-day timetable, a daily amal planner with prayer and Quran tracking, the Quran with translations and
recitation, sourced duas, tasbih and zakat, and reminders (web push, email, calendar feed). Works fully as a guest;
an optional account syncs across devices. No ads; donations on the website only.

- Web: https://ramadan.tahmid.space (Vercel, deploys from `main`). The old host `ramadanplanner.tahmid.space` redirects (308)
  and must stay up: the Supabase reminder job still calls it (see Open items).
- Android: Trusted Web Activity in `android/` (Google Play, package `space.tahmid.ramadanplanner`)
- iOS: Capacitor shell in `ios/` (App Store, same bundle id)
- Desktop: Tauri 2 shell in `src-tauri/` (not released)

## Stack

TanStack Start + React 19, Tailwind, Prisma on Supabase Postgres (RLS on every public table), Clerk for sign-in,
use-intl (bn, en), Vercel hosting, AlAdhan for prayer times with a local `adhan` fallback
(`src/lib/local-prayer-times.ts`), Stripe (test mode only) for website donations, Resend for email.

Read next: `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/api.md`, `docs/apps.md`, `docs/store-listing.md`,
`docs/security.md`, `docs/I18N.md`, `CHANGELOG.md`.

## Run it

```bash
npm ci
npm run dev            # http://localhost:3000
npm test               # vitest
npm run test:e2e       # playwright (needs a build)
npm run translations:check
```

Local and CI builds need `DATABASE_URL`, `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`; CI uses placeholder
values (see `.github/workflows`). Never commit real keys.

## Release status

| Area | Status |
| --- | --- |
| Web 1.0.0 | Live on `main`. Privacy page, data export and account deletion in Settings. |
| Prayer times | AlAdhan with the Islamic Foundation Bangladesh tune; local calculation when AlAdhan is down (labelled "Our calculation"). |
| Clerk | Live: production instance on `ramadan.tahmid.space`, DNS, SSL and mail verified, live publishable key served. A real sign-up and account deletion have not been recorded as tested. Phone sign-in is off (free plan). Google, Apple and Facebook each need production credentials in Clerk. |
| Monitoring | Browser Sentry and Microsoft Clarity (public pages only) are on in production. Server-side Sentry is off: its Vite plugin broke the database connection (#117). |
| Android | Upload key created; GitHub secrets set; `Android release` workflow builds the signed `.aab` (artifact `ramadan-planner-aab`). Not yet in Play Console. `/.well-known/assetlinks.json` is empty until `ANDROID_CERT_SHA256` is set. |
| iOS | Builds in the simulator from a Mac. It opened on its offline page while the site used Clerk's development keys; not re-checked since the live keys went in. Not yet in App Store Connect. |
| Donations | Off in production (no Stripe variables in Vercel); test mode only; never shown inside the store apps. |
| Religious content | Daily content not yet reviewed is hidden from the public API. Duas, ayahs and daily content still need a scholar's review. |

## Open items, in order

1. **Privacy disclosure (before any store submission)**: `/privacy` and the Data safety and App Privacy answers in
   `docs/store-listing.md` do not mention Sentry or Microsoft Clarity, which are live. Clarity records sessions on the
   public pages, without a Do Not Track check. Either disclose both, or remove `VITE_CLARITY_PROJECT_ID` and
   `VITE_SENTRY_DSN` from Vercel and redeploy.
2. **Clerk**: test a real sign-up, sign-in and account deletion on the live site. `CLERK_SECRET_KEY` is one value shared
   by Production, Preview and Development, while the publishable key is split; give Preview and Development the
   development secret so previews work and never hold the live one.
3. **Google Play**: create the app, upload the bundle to closed testing (text and answers in `docs/store-listing.md`),
   put the App signing key SHA-256 and the upload certificate SHA-256, comma separated, in Vercel as
   `ANDROID_CERT_SHA256`, redeploy, check `/.well-known/assetlinks.json`, run the closed test (12+ testers, 14 days).
   Build a fresh bundle first: the existing one predates the host and logo change.
4. **App Store**: Apple Developer team, App Store Connect app, re-check the app in the simulator, signed build from a
   Mac, TestFlight (`docs/apps.md`).
5. **Scholar review** of religious content (`docs/content.md`, #33, #34, draft in #116).
6. **Social logins**: production credentials for Google, Apple and Facebook in Clerk.
7. **Reminder job**: point the Supabase cron job `push-dispatch-every-5-min` at `ramadan.tahmid.space` with a new
   migration, before the old host is ever removed.
8. Engineering follow-ups: per-user ±minute adjustment of prayer times (needs reminders and ICS changed too),
   loading Clerk only when needed, a lighter Bengali font, enforcing the CSP with a nonce, the tasbih bead ring, a
   two-column desktop timetable, a fallback for the ICS feed and `/api/ramadan` when AlAdhan is down, server-side Sentry.
9. Tag `v1.0.0` on `main` once the store builds are accepted.

## Open pull requests, reviewed 24 December 2026

| PR | Recommendation |
| --- | --- |
| #121 mysql2, parse5, semver patches | Merge. CI green; clears the high alert. Replaces #120. |
| #104 Ask: remove "public domain" claim | Merge. CI green, two strings. |
| #118 GitHub Actions updates | Merge. CI green; then run the Android release workflow once, it uses the new upload action. |
| #116 Daily content draft and guarded seed | Merge the tooling when wanted; it cannot write until a scholar approves. |
| #119 20 npm updates | Not as is: lock file out of sync (`npm ci` fails). Regenerate it, then test sign-in. |
| #95 Quran translation cache | Conflicts. Most of it landed in #87; still useful: not caching incomplete chapters. Redo as a small PR. |
| #123 Second handover guide | Close. `docs/handover.md` and this file differ only by case and collide on macOS and Windows. |
| #97 Revert of the release polish | Close. Outdated and conflicting; the test it was opened for passes on `main`. |
| #120, #75, #76 semver, Node 26 types, TypeScript 7 | Close. #121 covers semver; the project runs Node 22; typescript-eslint does not accept TypeScript 7 yet. |

## Open issues, checked against `main` on 24 December 2026

- **Look fixed, can be closed after a glance:** #30, #31 (Quran reader), #48 (Bengali sign-in text), #49 (settings label), #50
  (offline claim), #51 (donation form gone in production), #53 (`/announcements`).
- **Partly checked:** #54 (tablet: `/plan` looks right, `/today` not checked), #55 (layout shift now under 0.01 locally; load
  time and page weight not re-measured), #57 (404 title and headings fixed; unused text keys not checked).
- **Still open:** #33, #34 (scholar), #56 (screens compared with Figma, not re-checked).

## Secrets and where they live (names only)

- **Vercel** (project `ramadan-planner`): `DATABASE_URL`, `DIRECT_URL`, Clerk keys, Resend, VAPID, `CRON_SECRET`, Sentry, Clarity,
  `ANDROID_CERT_SHA256` (to add).
- **GitHub Actions**: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`),
  `ANDROID_KEY_PASSWORD`.
- **Android upload key**: `~/Developer/keys/ramadan-planner-upload.jks` on the founder's Mac; its password is in that
  Mac's Keychain as "Ramadan Planner Android upload key". Back both up. Upload certificate SHA-256:
  `EB:00:61:D0:C5:36:7E:F1:3A:3B:B9:68:72:22:80:22:CC:78:98:52:4D:DE:08:D8:E5:4C:E9:68:6D:46:59:93`.
- **Supabase** project `nbsbfhtsnitkchclxlwx`; **Clerk** app `app_2k2Z88zZbXlsDLWFpnU8L1kUt0U`; DNS for
  `tahmid.space` is on Vercel (note: a record under `x.ramadanplanner` stops the `*` wildcard covering
  `ramadanplanner`, so that name has its own CNAME).

## Design

Figma file `obgy329uiFD871GV1NbuF8` (https://www.figma.com/design/obgy329uiFD871GV1NbuF8) is the design source:
research, foundations, screens (pages 04–05, 10–12), brand and logo (13–14) and the admin dashboard (15).

- **Tokens:** variable collections "v4 · Color" (Light, Dark) and "v4 · Layout" match `src/styles/globals.css`; each
  variable that has a CSS counterpart carries it as WEB code syntax (`var(--rp-…)`). Text styles "v4/bn", "v4/en" and
  "v4/ar" match the `.rp-*` type roles.
- **Page "16 Handover · Design system = code"** shows every colour token in Light and Dark, the radii and the type
  ramp, all bound to those variables and styles. Checked against the code on 23 December 2026: values matched;
  `bg/inverse`, `text/on-inverse` and `state/done` were added to Figma.
- Change a token in both places.

## Working rules the project has followed

- Work on a branch, open a pull request to `main`, merge on green CI after checking the Vercel preview of that exact
  commit, with screenshots in bn/en, light/dark, phone/desktop.
- Stripe stays in test mode; no production database, DNS or Clerk-production change without the owner's go-ahead.
- Religious text is never rewritten and is shown only with its source; unreviewed content stays hidden.
- New dependencies must be versions at least two weeks old.
