# Handover: Ramadan Planner (রমজান প্ল্যানার)

State of the project on 2 January 2027, for whoever picks it up next. Ramadan 1448 starts around 9 February 2027.
Everything below is in this repository; nothing lives only on a laptop except the Android upload key (see Secrets).

## What it is

A free, Bengali-first Ramadan companion: sehri, iftar and prayer times for every Bangladesh district and cities
worldwide, a 30-day timetable, a daily amal planner with prayer and Quran tracking, the Quran with translations and
recitation, sourced duas, Qibla, tasbih and zakat, and reminders (web push, email, calendar feed). Works fully as a guest;
an optional account syncs across devices. No ads; donations on the website only.

- Web: https://ramadan.tahmid.space (Vercel, deploys from `main`). The old host `ramadanplanner.tahmid.space` redirects (308)
  so that old links keep working; the Supabase reminder job calls the new host since migration 015 (26 December 2026).
- Android: Trusted Web Activity in `android/` (Google Play, package `space.tahmid.ramadanplanner`)
- iOS: Capacitor shell in `ios/` (App Store, same bundle id)
- Desktop: Tauri 2 shell in `src-tauri/` (unsigned installers from GitHub Actions › Desktop release; not released)
- AI assistants: public read-only MCP server at `/mcp` (`docs/ai.md`)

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
| Monitoring | Browser Sentry is on in production; Microsoft Clarity is on for the public pages, only after the visitor allows it. Server errors go to Sentry without its Vite plugin, which broke the database connection (#117), and without personal text (`src/instrument.server.ts`). Every reminder run checks in with the Sentry cron monitor `reminders` (`src/server/cron-checkin.ts`): three missed or failed runs (15 minutes) mean the scheduler, the site or the database is down, and Sentry emails. |
| Android | Upload key created; GitHub secrets set; `Android release` workflow builds the signed `.aab` (artifact `ramadan-planner-aab`). Not yet in Play Console. `/.well-known/assetlinks.json` lists the upload key; Google Play's own signing key still has to be added with `ANDROID_CERT_SHA256`. |
| iOS | Builds in the simulator from a Mac. It opened on its offline page while the site used Clerk's development keys; not re-checked since the live keys went in. Not yet in App Store Connect. |
| Donations | Off in production (no Stripe variables in Vercel); test mode only; never shown inside the store apps. |
| Religious content | Daily content not yet reviewed is hidden from the public API. Duas, ayahs and daily content still need a scholar's review. |

## Open items, in order

The founder's steps for the February launch, with dates and checks, are in [launch-steps.md](launch-steps.md).

1. **Store privacy forms**: `/privacy` discloses Sentry and Microsoft Clarity, and Clarity waits for the cookie banner.
   Enter the matching Data safety and App Privacy answers from `docs/store-listing.md`, including the Sentry lines.
2. **Clerk**: test a real sign-up, sign-in and account deletion on the live site. `CLERK_SECRET_KEY` is one value shared
   by Production, Preview and Development, while the publishable key is split; give Preview and Development the
   development secret so previews work and never hold the live one.
3. **Google Play**: create the app, upload the bundle to closed testing (text and answers in `docs/store-listing.md`),
   put the App signing key SHA-256 and the upload certificate SHA-256, comma separated, in Vercel as
   `ANDROID_CERT_SHA256`, redeploy, check `/.well-known/assetlinks.json`, run the closed test (12+ testers, 14 days).
   Use the newest `ramadan-planner-aab` from GitHub Actions › Android release (2 January 2027 or later).
4. **App Store**: Apple Developer team, App Store Connect app, re-check the app in the simulator, signed build from a
   Mac, TestFlight (`docs/apps.md`).
5. **Scholar review** of religious content (`docs/content.md`, `docs/hadith.md`, #33, #34, draft in `content/daily-content.plan.json`).
   Also `docs/quran-duas.md`: 51 duas chosen by ayah reference, hidden until approved (`quranDuas` in `src/config/features.ts`).
6. **Social logins**: production credentials for Google, Apple and Facebook in Clerk.
7. Engineering follow-ups: the ±minute adjustment of prayer times in account reminders, email and ICS (screens have it; needs a profile column),
   (done in release 3: Clerk loads only for a session or a sign-in page; the Bengali font is 137 KB, `scripts/build-bengali-font.py`).
   Every year: when the Islamic Foundation publishes the next timetable, replace `src/lib/ifb-1448.ts` (its header says
   where the figures come from). Without it the app falls back to the calculated times.
   Also run `node scripts/generate-brand-assets.mjs districts` with the new year in `scripts/brand/og-district.svg`.
8. **Fitra rate**: when the Islamic Foundation announces the 1448 rate (late in February 2027, going by last year), put the
   figures, the notice's address and its date in `ANNOUNCED_FITRA` (`src/lib/fitra.ts`). Until then `/zakat` says it is not
   published and people type the rate they were given.
9. Tag `v1.0.0` on `main` once the store builds are accepted.

## Pull requests

One release pull request at a time. The useful parts of #95, #104, #116, #118 and #121 are in the AI assistants release;
#75, #76, #97, #119, #120 and #123 were closed. #119 (20 npm updates, with minor versions of TanStack Start and Clerk) is
left for after launch, because it needs sign-in tested by hand.

## Open issues, checked on 2 January 2027

- **Closed after checking:** #50, #51, #53, #57; and with the "faster and offline" release #30, #31, #48 and #49.
- **Closed:** #56 (settings are one popup over every page: `src/lib/settings-popup.ts`; the founder asked for quick switches instead of
  the rows of Figma D2).
- **Dependabot:** #179, #180 and #186 wait until each version is two weeks old (about 8 January).
- **Founder to look:** #54 (tablet layout: every page is at most 640 px wide and centred up to 899 px).
- **Needs the founder or a scholar:** #33 (migrations 013 and 014 are live since 25 December 2026: review columns, and only approved rows readable from
  outside; the texts themselves need review), #34 (review
  of the daily texts at `/admin/daily-content`; then turn on `dailyContent` in `src/config/features.ts`).
- **Hidden until a scholar answers:**
  - The sehri niyyah (`niyyah` in `src/config/features.ts`).
  - Replacements from QuranEnc.com for the 44 meanings below (`docs/ayah-meanings.md`, flag `ayahMeanings`).
  - The Bengali meaning of 44 ayahs that are damaged in the publisher's own file (Tanzil `bn.bengali`); `shownBengali` in
    `src/lib/quran-text.ts` shows a note instead, and the Arabic and English stay. They need a correct source: 2:230 3:33 3:97 3:125 5:9
    5:64 6:83 6:151 9:28 9:86 10:83 11:40 12:76 13:4 16:5 16:7 16:44 17:59 17:111 18:95 20:59 20:96 22:3 22:41 23:68 23:71 23:88
    24:55 24:60 26:211 27:19 27:64 28:40 28:46 28:71 30:18 40:3 46:15 47:4 51:34 52:48 59:23 65:6 82:19.
  - The "every day" group on `/duas` (`docs/daily-duas.md`, flag `dailyDuas`): 67 hadiths with a dua or dhikr, from the same source and script.
  - The hadith page (`docs/hadith.md`): 51 hadiths on fasting, copied unchanged from HadeethEnc.com by `scripts/build-hadith.ts`. When
    they are approved, turn on `hadith` in `src/config/features.ts`; that also puts the page in the menu and the sitemap.
  - Tafsir, pronunciation and word-by-word meaning in the Quran reader (`docs/quran-extras.md`, flags `tafsir` and `wordByWord`). The
    last two also need `QF_CLIENT_ID` and `QF_CLIENT_SECRET` in Vercel.
  - The Quran duas (`docs/quran-duas.md`). Two of them are damaged ayahs too, so correct those before turning the group on.
- **Offline:** `public/offline.html` shows the times saved by `src/components/layout/offline-snapshot.tsx`. `/quran` and
  `/quran/N` open `public/offline-quran.html`, which reads the surahs kept by `src/lib/quran-offline.ts` (Cache Storage
  `rp-quran-v1`: every opened surah, or all 114 from the Quran page). Neither page holds anything about an account, and page
  HTML is never cached. After correcting Quran text in the database, bump `QURAN_CACHE` there and in `offline-quran.html` and
  delete the old cache in `sw.js`. The planner still needs a connection to open.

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
the app's screens (17), the component system (12), homepage (11), brand and logo (13–14) and the admin dashboard (15).
Everything under the page "Archive · old explorations" is kept for history only.

- **Tokens:** variable collections "v4 · Color" (Light, Dark) and "v4 · Layout" match `src/styles/globals.css`; each
  variable that has a CSS counterpart carries it as WEB code syntax (`var(--rp-…)`). Text styles "v4/bn", "v4/en" and
  "v4/ar" match the `.rp-*` type roles.
- **Page "16 Handover · Design system = code"** shows every colour token in Light and Dark, the radii and the type
  ramp, all bound to those variables and styles. Checked against the code on 23 December 2026: values matched;
  `bg/inverse`, `text/on-inverse` and `state/done` were added to Figma.
- **Page "17 App · clean journey (current)"** holds the phone screens, each in Bengali and English, Light and Dark. The
  rules: 32 px between sections, 12 px under a heading, a visible edge on every control, no source or help lines unless
  the reader must act on them. Change a screen there first, then in the code.
- Change a token in both places.

## Working rules the project has followed

- Work on a branch, open a pull request to `main`, merge on green CI after checking the Vercel preview of that exact
  commit, with screenshots in bn/en, light/dark, phone/desktop.
- Stripe stays in test mode; no production database, DNS or Clerk-production change without the owner's go-ahead.
- Religious text is never rewritten and is shown only with its source; unreviewed content stays hidden.
- New dependencies must be versions at least two weeks old.
