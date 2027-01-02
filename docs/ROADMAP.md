# Plan: Ramadan 1448

The one plan for the whole project, written 25 December 2026. It replaces the old phase list. Day-to-day state is in
[HANDOVER.md](HANDOVER.md); research is in [research/](research/2026-11-03-competitor-analysis.md).

**Goal:** the Bengali Ramadan planner people trust and open every day. A planner, not a library: competitors already do
content; few help someone get through the month. Free core, no ads, no login wall.

**Dates that do not move** (moon dates are estimates)

| Date | What |
| --- | --- |
| 23-24 Jan 2027 | Shab-e-Barat: when people start preparing |
| 8 Feb | Moon sighting evening; most installs come from now to day 5 |
| 9 Feb | 1 Ramadan in Bangladesh (most likely) |
| 28 Feb to 8 Mar | Odd nights of the last ten |
| 10-11 Mar | Eid al-Fitr |

## Where we stand, checked 25 December

- Web 1.0 is live. 2 accounts, 0 saved daily logs, 1 push subscriber: this is before launch, so there is no usage to learn from yet.
- **Sign-in is broken in production.** The saved `CLERK_SECRET_KEY` contains a "…" character, so the shortened key shown on
  screen was probably copied instead of the full one. Errors were still logged on 24 December.
- **The database was unreachable from the site from 18 to 21 December** (713 failed reminder runs) and no alert reached anyone.
  Fixed since, but the same failure in Ramadan would silently stop reminders.
- Google, Facebook and Apple sign-in have no production credentials.
- 30 daily texts are waiting for a scholar; the app shows a verified ayah instead.

## Releases (one pull request each)

### 1. Complete planner: 28 December

Built in parallel by separate agents, then combined.

| Work | Issue | Status |
| --- | --- | --- |
| Today and Timetable open with the times already there (under 2.5 s on a slow phone) | #55 | Live 26 December |
| My Ramadan: 30-day progress, last ten nights, end-of-month recap | | Live 26 December |
| Qibla compass; ±minute adjustment per prayer | | Live 26 December |
| Quran offline, search, copy and share, repeat; dua search and favourites; tasbih ring | #56 | Live 26 December |
| Settings as designed; tablet and desktop layouts | #54, #56 | Live 26 December |
| Daily text review screen for admins | #33 | Live 26 December |

Done when: full test run green; reviewed by separate agents for security, accessibility and bugs; screenshots checked on
phone, tablet and desktop, light and dark, bn and en; live site checked.

### 2. Trust: 4 January

- Sign-up, sign-in, sync and account deletion tested on the live site (needs the Clerk key).
- Move a guest's earlier records into the account at first sign-in. **Live 26 December.** To check with a real account.
- Alerts when the site, the database or the reminder job fails; server error tracking that does not break the database. **Live 26 December.**
- Reminder job moved to the new address (migration 015). **Live 26 December.** Every reminder type tested on a
  real phone (needs the Clerk key).
- Sehri and iftar compared with the Islamic Foundation table for all 64 districts. **Done 26 December:** all 1,920 days match on the live site.
- Backups: the database is on Supabase's free plan. **Founder decision** before real users arrive.
- Load test. **Done 26 December** on one local server: 145 requests a second, none failed, memory steady.

Founder's decision, 27 December: not 17 January, everything the team can do is finished by **1-2 January**.

### 3. Ramadan-ready: 29 December

- "Waiting for the moon" state for 7-8 February, and a start date we can change without a new release.
- Eid preparation and fitra (only with the official published rate).
- Scholar-approved daily texts switched on.
- Lighter Bengali font, sign-in code loaded only when needed, stricter script policy (per-request nonce).
- Consistent icon set; search and share pages for "sehri iftar time" by district.

### Beta 30 December to 1 January, web launch 2 January

**Gate (founder's decision, 27 December): nobody outside the team is invited until the web app and the mobile app both pass this list.**

- [ ] Release 3 live and checked; no open crash in Sentry
- [ ] Real account on the live site: sign up, sign in, sync on two devices, sign out, delete (needs the Clerk key)
- [ ] A reminder arrives on a real phone, on time, with the app closed
- [ ] Android app installed on a real phone: opens without the browser bar, sign-in, reminder, offline, Back button
- [ ] iPhone app on a real iPhone: the same, with its own reminders or clearly without them (needs the Mac and the Apple account)
- [ ] Every main screen looked at on a phone and a desktop, bn and en, light and dark

10 to 30 real people use it for three days; fix what they hit. Then watch real use through January. From 1 February only fixes ship.

### During and after Ramadan

Daily check of errors and reminders. Recap at Eid. Then watch, TV and Vision apps, decided on real usage.

## Apps

| Platform | Plan | Needs |
| --- | --- | --- |
| Install from the browser (all devices) | Works now; polish in release 1 | |
| Android | Signed bundle with the crash fix ready 2 January (GitHub Actions › Android release). Closed test starts the day the account and testers exist: 14 days with 12 testers, then Google's review | Play Console, 12 testers |
| iPhone, iPad | TestFlight and submission within days of the account and the Mac; Apple's review sets the rest | Apple Developer account, the Mac |
| Mac, Windows | Unsigned installers ready 1 January (GitHub Actions › Desktop release) | The Mac; signing certificates |
| Claude, ChatGPT | `/mcp` server is live; submit to the directories after release 2 | Founder's accounts |

## Only the founder can do these

| By | What | Without it |
| --- | --- | --- |
| 27 Dec | Copy the full `sk_live` key from Clerk into Vercel (Production) | Nobody can sign in |
| 29 Dec | Find a scholar for 30 texts, three duas and the Quran dua selection (#33, #34) | Daily texts stay hidden |
| 29 Dec | Google sign-in credentials (Facebook and Apple can follow) | Email sign-in only |
| 29 Dec | Play Console and 12 testers | Android misses Ramadan |
| 29 Dec | Apple Developer account, the Mac connected | iPhone app misses Ramadan |
| 1 Jan | Stripe live, or launch without donations | Donations stay off |

## Biggest risks

1. **The scholar review is late.** Fallback: launch with the verified ayah only.
2. **Store reviews run late.** Fallback: the installable web app is the launch product; the stores are extra.
3. **Reminders fail quietly.** Release 2 exists for this; calendar export is the backup.
4. **Too many features.** After release 3 nothing new is added before Eid.

## Not now

Paid tier, bKash and SSLCommerz, SMS alerts, family groups, AI chatbot, hadith library, quiz, books. Never: ads, selling data.

## How we work

Agents build separate parts at the same time, each in its own copy; one release pull request combines them; different agents
review; then merge and check the live site. Connected tools: Supabase (data), Vercel (hosting, errors), Clerk (sign-in),
Sentry (crashes), Figma (approved designs), GitHub (issues, checks).
