# Handover: Ramadan Planner (রমজান প্ল্যানার)

State of the project on 23 December 2026, for whoever picks it up next. Ramadan 1448 starts around 9 February 2027.
Everything below is in this repository; nothing lives only on a laptop except the Android upload key (see Secrets).

## What it is

A free, Bengali-first Ramadan companion: sehri, iftar and prayer times for every Bangladesh district and cities
worldwide, a 30-day timetable, a daily amal planner with prayer and Quran tracking, the Quran with translations and
recitation, sourced duas, tasbih and zakat, and reminders (web push, email, calendar feed). Works fully as a guest;
an optional account syncs across devices. No ads; donations on the website only.

- Web: https://ramadanplanner.tahmid.space (Vercel, deploys from `main`)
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
| Clerk | Production instance created for `ramadanplanner.tahmid.space`; its DNS records are in Vercel and verified. **The site still uses the development keys** until the live keys are set in Vercel (see Open items). Phone sign-in is off (free plan). Social: Google, Apple, Facebook enabled; each needs its own production credentials in Clerk. |
| Android | Upload key created; GitHub secrets set; `Android release` workflow builds the signed `.aab` (artifact `ramadan-planner-aab`). Not yet in Play Console. `/.well-known/assetlinks.json` is empty until `ANDROID_CERT_SHA256` is set. |
| iOS | Builds and runs in the simulator from a Mac. Opens on its offline page while the site uses Clerk's development keys (likely cause: Clerk's dev handshake leaves the app-bound domains). Not yet in App Store Connect. |
| Donations | Stripe test mode only; off inside the store apps. |
| Religious content | Daily content not yet reviewed is hidden from the public API. Duas, ayahs and daily content still need a scholar's review. |

## Open items, in order

1. **Clerk live keys**: in the Clerk dashboard (Production, API keys) copy the `pk_live_…` and `sk_live_…` keys into
   Vercel Production as `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`, redeploy, then test a real sign-up and
   account deletion. Re-check the iOS app afterwards.
2. **Google Play**: create the app, upload the bundle to closed testing (text and answers in `docs/store-listing.md`),
   copy the App signing key SHA-256 into Vercel as `ANDROID_CERT_SHA256`, run the closed test (12+ testers, 14 days).
3. **App Store**: Apple Developer team, App Store Connect app, signed build from a Mac, TestFlight (`docs/apps.md`).
4. **Social logins**: production credentials for Google, Apple and Facebook in Clerk.
5. **Scholar review** of religious content (`docs/content.md`).
6. Engineering follow-ups: per-user ±minute adjustment of prayer times (needs reminders and ICS changed too),
   loading Clerk only when needed, a lighter Bengali font, enforcing the CSP with a nonce, the tasbih bead ring, a
   two-column desktop timetable, a fallback for the ICS feed and `/api/ramadan` when AlAdhan is down.
7. Tag `v1.0.0` on `main` once the store builds are accepted.

## Secrets and where they live (names only)

- **Vercel** (project `ramadan-planner`): `DATABASE_URL`, Clerk keys, Stripe test keys, Resend, VAPID, `CRON_SECRET`,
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
