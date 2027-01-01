# Store listings: Google Play and App Store

What to paste into Play Console and App Store Connect for version 1.0.0. The answers describe what the code does
today (see `/privacy`, `src/server/account-impl.ts`, `src/lib/track.ts`, `src/lib/monitoring.ts`); update both if that changes.

## Shared details

| Field | Value |
| --- | --- |
| App name | Ramadan Planner (bn: রমজান প্ল্যানার) |
| Package / bundle id | `space.tahmid.ramadanplanner` |
| Category | Lifestyle (App Store secondary: Reference) |
| Privacy policy URL | https://ramadan.tahmid.space/privacy |
| Support URL / email | https://ramadan.tahmid.space/contact · contact@tahmid.space |
| Website | https://ramadan.tahmid.space |
| Price | Free. No ads, no in-app purchases |
| Account needed? | No. Everything works as a guest; reviewers need no login |
| Account deletion | In the app: Settings → Delete account. Signed-out web requests: https://ramadan.tahmid.space/privacy#account-deletion |

## Text

**Short description** (Play, 80 characters max)
- en: `Sehri, iftar and prayer times, amal planner, Quran and duas for Ramadan.` (72)
- bn: `আপনার রমজানের প্রতিদিনের সঙ্গী: সেহরি-ইফতারের সময়, আমল, কুরআন ও দোয়া`

**App Store subtitle** (30 max)
- en: `Sehri, iftar & prayer times`
- bn: `সেহরি, ইফতার ও নামাজের সময়`

**App Store keywords** (100 max, comma separated, no spaces)
`ramadan,sehri,iftar,prayer times,namaz,salah,quran,dua,tasbih,zakat,bangladesh,muslim,fasting,roza`

**Full description** (en)

> Your Ramadan companion, in Bengali and English. Free, with no ads.
>
> • Sehri, iftar and prayer times for all 64 districts of Bangladesh and cities worldwide, with the method shown.
>   For Ramadan 2027, sehri and iftar in Bangladesh come from the official Islamic Foundation Bangladesh timetable.
> • The full 30-day Ramadan timetable with the three ashras.
> • A daily amal planner, prayer and Quran tracking, khatam progress and a private journal.
> • The Quran with Arabic, Bengali and English translations, and recitation.
> • Sourced duas, a tasbih counter and a zakat calculator.
> • Reminders for sehri, iftar and each prayer.
>
> No account needed: use it as a guest and your data stays on your phone. Sign in only if you want it on your other
> devices. You can download or delete your data at any time from Settings.

**Full description** (bn)

> আপনার রমজানের প্রতিদিনের সঙ্গী, বাংলা ও ইংরেজিতে। বিনামূল্যে, বিজ্ঞাপন ছাড়া।
>
> • বাংলাদেশের ৬৪ জেলা ও বিশ্বের নানা শহরের সেহরি, ইফতার ও নামাজের সময়, হিসাবের পদ্ধতিসহ।
>   ২০২৭ সালের রমজানে বাংলাদেশের সেহরি ও ইফতারের সময় ইসলামিক ফাউন্ডেশন বাংলাদেশের সরকারি সময়সূচি থেকে নেওয়া।
> • রহমত, মাগফিরাত ও নাজাতের দশক ধরে সাজানো পুরো ৩০ দিনের রমজানের সময়সূচি।
> • দিনের আমলের তালিকা, নামাজ ও কুরআন পড়ার হিসাব, খতমের পরিকল্পনা ও নিজের রমজান ডায়েরি।
> • বাংলা ও ইংরেজি অনুবাদ আর তিলাওয়াতসহ পুরো কুরআন।
> • সূত্রসহ দোয়া, তাসবিহ গোনা ও যাকাতের হিসাব।
> • সেহরি, ইফতার ও প্রতি ওয়াক্ত নামাজের রিমাইন্ডার।
>
> অ্যাকাউন্ট ছাড়াই ব্যবহার করা যায়, তখন তথ্য আপনার ফোনেই থাকে। অন্য ডিভাইসেও পেতে চাইলে সাইন ইন করুন।
> সেটিংস থেকে যেকোনো সময় নিজের তথ্য ডাউনলোড করতে বা মুছে ফেলতে পারবেন।

## Google Play: Data safety form

- **Does the app collect or share user data?** Yes, collects. Not shared (the services listed on /privacy act as
  service providers).
- **Encrypted in transit:** Yes. **Users can request deletion:** Yes (Settings in the app; signed-out requests use the web link above).
  Before entering the web link in Play Console, confirm the listed support inbox can handle deletion requests, then
  open the exact production link while signed out and check that the request instructions and address are visible.
- Data types collected, all for *App functionality*, none for ads or marketing:
  - Location → *Approximate location* (rounded to about 1 km). Optional, stored only with an account.
  - Personal info → *Name*, *Email address*. Only with an account (sign-in).
  - App activity → *Other user-generated content* (planner, journal). Only with an account.
  - App activity → *App interactions* (usage counts, linked to the account when signed in; also *Analytics*). Skipped under Do Not Track.
  - App info and performance → *Crash logs*, *Diagnostics* (Sentry error reports and page-load times; no name, email or
    cookies). Microsoft Clarity never runs in the apps, so there is nothing to declare for it.
- **Ads:** No. **Target audience:** 13 and over. **Content rating:** answer the questionnaire as a reference/lifestyle
  app with no violence, gambling, user-to-user chat or user-generated content shared with others.
- **App access:** "All functionality is available without special access."

## App Store: App Privacy ("nutrition label")

- Data used to track you: **None**.
- Data linked to you (only when signed in), purpose *App Functionality*:
  - Contact Info → Name, Email Address.
  - Location → Coarse Location.
  - User Content → Other User Content (planner, journal).
  - Usage Data → Product Interaction (also *Analytics*).
- Data not linked to you, purpose *App Functionality*: Diagnostics → Crash Data, Performance Data (Sentry).
- **Export compliance:** the app uses only standard HTTPS (`ITSAppUsesNonExemptEncryption` = NO in `Info.plist`).
- **Age rating:** 4+.

## Screenshots and graphics

Generated from the live site by `scripts/store-screenshots.mjs` into `store/` (bn and en):

| Store | Size | Files |
| --- | --- | --- |
| Google Play phone | 1080 × 2340 | `store/play/{bn,en}/*.png` |
| Google Play feature graphic | 1024 × 500 | `store/play/feature-graphic.png` |
| App Store 6.9" iPhone | 1320 × 2868 | `store/ios/{bn,en}/*.png` |
| Icon | 512 × 512 | `public/icons/icon-512.png` |
